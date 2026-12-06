<?php

namespace Tests\Feature\Slideshow;

use App\Models\Role;
use App\Models\Slide;
use App\Models\User;
use App\Services\Slideshow\SlideVideoOptimizer;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\RequiresPostgres;
use Tests\TestCase;

/**
 * Pantalla TV: alta optimizada de multimedia, lectura publica acotada y
 * limpieza de archivos al borrar.
 */
class SlideshowTest extends TestCase
{
    use DatabaseMigrations;
    use RequiresPostgres;

    protected $dropTypes = true;

    protected function setUp(): void
    {
        parent::setUp();
        $this->skipUnlessPostgresAvailable();

        Artisan::call('db:seed', ['--force' => true]);
        Storage::fake('public');
        SlideVideoOptimizer::forceAvailability(null);
    }

    protected function tearDown(): void
    {
        SlideVideoOptimizer::forceAvailability(null);
        parent::tearDown();
    }

    private function admin(): User
    {
        return User::where('email', 'admin@cronos.pos')->firstOrFail();
    }

    private function vendor(): User
    {
        $role = Role::firstOrCreate(['name' => 'vendor'], ['description' => 'vendor']);
        $user = User::create([
            'name' => 'Cajero',
            'email' => 'vendor-'.uniqid().'@cronos.pos',
            'password' => bcrypt('secret'),
            'status' => 'active',
        ]);
        DB::table('model_has_roles')->insert(['model_id' => $user->id, 'role_id' => $role->id]);

        return $user->fresh();
    }

    private function uploadImage(array $extra = [], int $w = 4000, int $h = 3000): Slide
    {
        $response = $this->actingAs($this->admin())->post('/api/slideshow/slides', [
            'file' => UploadedFile::fake()->image('tacos.jpg', $w, $h),
            ...$extra,
        ], ['Accept' => 'application/json']);

        $response->assertCreated();

        return Slide::findOrFail($response->json('data.id'));
    }

    public function test_image_upload_is_resized_and_gets_webp_and_thumbnail(): void
    {
        $slide = $this->uploadImage(['title' => 'Tacos al pastor', 'overlay_mode' => 'footer', 'overlay_size' => 30]);

        $this->assertSame(Slide::STATUS_READY, $slide->status);
        $this->assertSame(1920, $slide->width);   // 4000×3000 -> cabe en 2560×1440
        $this->assertSame(1440, $slide->height);
        $this->assertSame('Tacos al pastor', $slide->title);
        $this->assertSame('footer', $slide->overlay_mode);
        $this->assertSame('tacos', $slide->name);

        Storage::disk('public')->assertExists([$slide->path, $slide->thumbnail_path]);
        if (function_exists('imagewebp')) {
            Storage::disk('public')->assertExists($slide->webp_path);
        }
    }

    public function test_small_images_are_never_upscaled_and_flagged_as_low_resolution(): void
    {
        $slide = $this->uploadImage([], 800, 600);

        $this->assertSame(800, $slide->width);
        $this->assertTrue($slide->low_resolution);
    }

    public function test_unsupported_files_are_rejected(): void
    {
        $this->actingAs($this->admin())
            ->post('/api/slideshow/slides', [
                'file' => UploadedFile::fake()->create('menu.pdf', 100, 'application/pdf'),
            ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');
    }

    public function test_public_feed_only_exposes_showable_slides_without_internal_fields(): void
    {
        $visible = $this->uploadImage(['name' => 'Interno', 'title' => 'Pozole']);
        $hidden = $this->uploadImage(['is_active' => '0']);
        $expired = $this->uploadImage();
        $expired->update(['ends_at' => now()->subMinute()]);
        $future = $this->uploadImage();
        $future->update(['starts_at' => now()->addDay()]);

        $response = $this->getJson('/api/public/slideshow')->assertOk();

        $ids = collect($response->json('data.slides'))->pluck('id')->all();
        $this->assertSame([$visible->id], $ids);
        $this->assertNotContains($hidden->id, $ids);

        $first = $response->json('data.slides.0');
        $this->assertSame('Pozole', $first['text']['title']);
        $this->assertArrayNotHasKey('name', $first);
        $this->assertArrayNotHasKey('created_by', $first);
        // Relativa al origen: la TV entra por la IP de la red, no por APP_URL.
        $this->assertStringStartsWith('/storage/slides/', $first['url']);
        $this->assertNotEmpty($response->json('data.version'));
        $this->assertSame(8, $response->json('data.settings.default_duration'));
    }

    public function test_feed_version_changes_when_content_changes(): void
    {
        $slide = $this->uploadImage();
        $before = $this->getJson('/api/public/slideshow')->json('data.version');

        $this->actingAs($this->admin())->putJson("/api/slideshow/slides/{$slide->id}", ['title' => 'Nuevo'])->assertOk();

        $this->assertNotSame($before, $this->getJson('/api/public/slideshow')->json('data.version'));
    }

    public function test_reorder_and_delete_cleans_files(): void
    {
        $a = $this->uploadImage();
        $b = $this->uploadImage();

        $this->actingAs($this->admin())
            ->putJson('/api/slideshow/slides/reorder', ['ids' => [$b->id, $a->id]])
            ->assertOk();

        $this->assertSame([$b->id, $a->id], Slide::ordered()->pluck('id')->all());

        $paths = $a->fresh()->storedPaths();
        $this->actingAs($this->admin())->deleteJson("/api/slideshow/slides/{$a->id}")->assertOk();

        $this->assertDatabaseMissing('slides', ['id' => $a->id]);
        foreach ($paths as $path) {
            Storage::disk('public')->assertMissing($path);
        }
    }

    public function test_presentation_fields_are_validated(): void
    {
        $slide = $this->uploadImage();

        $this->actingAs($this->admin())
            ->putJson("/api/slideshow/slides/{$slide->id}", [
                'overlay_mode' => 'sideways',
                'text_position' => 'nowhere',
                'overlay_color' => 'red',
                'overlay_size' => 150,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['overlay_mode', 'text_position', 'overlay_color', 'overlay_size']);
    }

    public function test_crop_is_saved_exposed_and_can_be_cleared(): void
    {
        $slide = $this->uploadImage();

        $this->actingAs($this->admin())
            ->putJson("/api/slideshow/slides/{$slide->id}", ['crop_x' => 0, 'crop_y' => 10, 'crop_w' => 100, 'crop_h' => 56.25])
            ->assertOk();

        $this->getJson('/api/public/slideshow')
            ->assertJsonPath('data.slides.0.crop.y', 10)
            ->assertJsonPath('data.slides.0.crop.h', 56.25);

        // Fuera de la imagen o incompleto: rechazado.
        $this->actingAs($this->admin())
            ->putJson("/api/slideshow/slides/{$slide->id}", ['crop_x' => 50, 'crop_y' => 0, 'crop_w' => 80, 'crop_h' => 50])
            ->assertUnprocessable()->assertJsonValidationErrors('crop_w');
        $this->actingAs($this->admin())
            ->putJson("/api/slideshow/slides/{$slide->id}", ['crop_x' => 0])
            ->assertUnprocessable();

        $this->actingAs($this->admin())
            ->putJson("/api/slideshow/slides/{$slide->id}", ['crop_x' => null, 'crop_y' => null, 'crop_w' => null, 'crop_h' => null])
            ->assertOk();

        $this->getJson('/api/public/slideshow')->assertJsonPath('data.slides.0.crop', null);
    }

    public function test_crop_can_be_sent_with_the_upload(): void
    {
        $slide = $this->uploadImage(['crop_x' => '0', 'crop_y' => '0', 'crop_w' => '100', 'crop_h' => '42.1875']);

        $this->assertSame(['x' => 0.0, 'y' => 0.0, 'w' => 100.0, 'h' => 42.1875], $slide->crop());
    }

    public function test_vendors_cannot_manage_the_slideshow(): void
    {
        $this->actingAs($this->vendor())->getJson('/api/slideshow/slides')->assertForbidden();
    }

    public function test_settings_round_trip(): void
    {
        $this->actingAs($this->admin())
            ->putJson('/api/slideshow/settings', ['default_duration' => 12, 'transition' => 'zoom'])
            ->assertOk();

        $this->getJson('/api/public/slideshow')
            ->assertJsonPath('data.settings.default_duration', 12)
            ->assertJsonPath('data.settings.transition', 'zoom');
    }

    public function test_without_ffmpeg_mov_is_rejected(): void
    {
        SlideVideoOptimizer::forceAvailability(false);

        $mov = UploadedFile::fake()->createWithContent('clip.mov', "\x00\x00\x00\x14ftypqt  \x00\x00\x00\x00qt  ");

        $this->actingAs($this->admin())
            ->post('/api/slideshow/slides', ['file' => $mov], ['Accept' => 'application/json'])
            ->assertUnprocessable();
    }

    public function test_video_is_optimized_to_mp4_with_poster_when_ffmpeg_is_available(): void
    {
        if (! Process::run(['ffmpeg', '-version'])->successful()) {
            $this->markTestSkipped('ffmpeg no esta instalado.');
        }

        $source = tempnam(sys_get_temp_dir(), 'vid').'.mp4';
        Process::run([
            'ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=2560x1440:rate=30',
            '-t', '2', '-pix_fmt', 'yuv420p', $source,
        ])->throw();

        $response = $this->actingAs($this->admin())->post('/api/slideshow/slides', [
            'file' => new UploadedFile($source, 'promo.mp4', 'video/mp4', null, true),
        ], ['Accept' => 'application/json'])->assertCreated();

        // QUEUE_CONNECTION=sync: el job ya corrio.
        $slide = Slide::findOrFail($response->json('data.id'));
        $this->assertSame(Slide::STATUS_READY, $slide->status);
        $this->assertSame('video/mp4', $slide->mime_type);
        $this->assertSame(1080, $slide->height);
        $this->assertNotNull($slide->poster_path);
        Storage::disk('public')->assertExists([$slide->path, $slide->poster_path, $slide->thumbnail_path]);
        Storage::disk('public')->assertMissing(dirname($slide->path).'/source.mp4');

        @unlink($source);
    }
}
