import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { prefetchRoute } from '../../api/resources';

const navGroups = [
  {
    label: 'VENTAS',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: 'M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25a2.25 2.25 0 0 1-2.25-2.25v-2.25Z' },
      { label: 'Punto de Venta', path: '/pos', icon: 'M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z' },
      { label: 'Tickets', path: '/ticket-config', icon: 'M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z' },
      { label: 'Historial', path: '/admin/ventas', icon: 'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z' },
    ],
  },
  {
    label: 'CATÁLOGO',
    items: [
      { label: 'Productos', path: '/products', icon: 'M20.25 7.5l-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z' },
      { label: 'Categorías', path: '/categories', icon: 'M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3Z M6 6h.008v.008H6V6Z' },
      { label: 'Promociones', path: '/promotions', icon: 'M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 0 0-2.455 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z' },
      { label: 'Pantalla TV', path: '/admin/pantalla-tv', icon: 'M6 20.25h12m-7.5-3v3m3-3v3m-10.125-3h17.25c.621 0 1.125-.504 1.125-1.125V4.875c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125Z' },
    ],
  },
  {
    label: 'LOGÍSTICA',
    items: [
      { label: 'Almacén', path: '/stock-movements', icon: 'M13.5 21v-7.5a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349M3.75 21V9.349m0 0a3.001 3.001 0 0 0 3.75-.615A2.993 2.993 0 0 0 9.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 0 0 2.25 1.016c.896 0 1.7-.393 2.25-1.015a3.001 3.001 0 0 0 3.75.614m-16.5 0a3.004 3.004 0 0 1-.621-4.72l1.189-1.19A1.5 1.5 0 0 1 5.378 3h13.243a1.5 1.5 0 0 1 1.06.44l1.19 1.189a3 3 0 0 1-.621 4.72M6.75 18h3.75a.75.75 0 0 0 .75-.75V13.5a.75.75 0 0 0-.75-.75H6.75a.75.75 0 0 0-.75.75v3.75c0 .414.336.75.75.75Z' },
      { label: 'Caja Chica', path: '/petty-cash', icon: 'M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0h.008v.008H18V10.5Zm-12 0h.008v.008H6V10.5Z' },
      { label: 'Cierres de Caja', path: '/admin/cierres', icon: 'M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z' },
      { label: 'Auditoría de Cierres', path: '/admin/cash-closings-audit', adminOnly: true, icon: 'M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z' },
    ],
  },
  {
    label: 'ADMINISTRACIÓN',
    items: [
      { label: 'Usuarios', path: '/admin/usuarios', icon: 'M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z' },
      { label: 'Roles y Permisos', path: '/admin/roles-permisos', icon: 'M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z' },
      { label: 'Métodos de Pago', path: '/admin/metodos-pago', icon: 'M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z' },
      { label: 'Mesas', path: '/admin/mesas', icon: 'M3 9.75h18M4.5 9.75v-.75a7.5 7.5 0 0 1 15 0v.75M8.25 9.75V21m7.5-11.25V21M12 3v-.75' },
      { label: 'Finanzas', path: '/finance', icon: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z' },
      { label: 'Notificaciones', path: '/profile/notifications', icon: 'M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0' },
      { label: 'Plantillas Email', path: '/admin/notificaciones/plantillas', icon: 'M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75' },
      { label: 'Biblioteca de Medios', path: '/admin/medios', icon: 'm2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z' },
      { label: 'Auditoría de Medios', path: '/admin/medios/auditoria', adminOnly: true, icon: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25' },
      { label: 'Monitor de Jobs', path: '/admin/jobs-monitor', adminOnly: true, icon: 'M5.25 14.25h13.5m-13.5 0a3 3 0 0 1-3-3m3 3a3 3 0 1 0 0 6h13.5a3 3 0 1 0 0-6m-16.5-3a3 3 0 0 1 3-3h13.5a3 3 0 0 1 3 3m-19.5 0a4.5 4.5 0 0 1 .9-2.7L5.7 5.1a3 3 0 0 1 2.4-1.2h7.8a3 3 0 0 1 2.4 1.2l2.55 3.45a4.5 4.5 0 0 1 .9 2.7m0 0a3 3 0 0 1-3 3m0 3.75h.008v.008h-.008v-.008Zm0-9.75h.008v.008h-.008V8.25Z' },
      { label: 'Configuracion', path: '/admin/configuracion', icon: 'M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' },
      { label: 'Papelera', path: '/admin/papelera', icon: 'M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0' },
    ],
  },
];

/**
 * Entries whose path is a prefix of another entry's, and therefore have to be
 * matched EXACTLY.
 *
 * A NavLink highlights on its own path and on everything nested beneath it. So
 * "Biblioteca de Medios" (/admin/medios) stayed lit while the user was on
 * "Auditoria de Medios" (/admin/medios/auditoria), and the menu showed two
 * selected entries at once.
 *
 * The set is DERIVED from navGroups rather than hand-flagged, which is what
 * keeps it correct: adding a nested destination in the future marks its parent
 * automatically, and no entry is made exact that does not need to be. That
 * distinction matters — /products legitimately owns /products/create and
 * /products/:id/edit, which are routes but not menu entries, so it keeps
 * partial matching and stays highlighted while a product is being edited.
 */
const exactMatchPaths = (() => {
  const paths = navGroups.flatMap((group) => group.items.map((item) => item.path));

  return new Set(
    paths.filter((path) => paths.some((other) => other !== path && other.startsWith(`${path}/`)))
  );
})();

export default function Sidebar({ collapsed, onToggle, mobileOpen = false, onCloseMobile }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navRef = useRef(null);
  const isAdmin = user?.roles?.includes('admin');

  /*
   * Keeps the selected menu entry visible after a mount.
   *
   * WHAT — the navigation is taller than the viewport on laptop screens, and
   * its scroll position is browser state, not React state: refreshing the page
   * on /admin/papelera rebuilt the list scrolled to the top, with the entry the
   * user was working on somewhere below the fold. This centers it instead.
   *
   * HOW — the active link is found in the DOM rather than derived from
   * `pathname`, because React Router already solved the matching: NavLink
   * stamps `aria-current="page"` on whichever entry it considers active,
   * including partial and nested matches that a string comparison would get
   * wrong. `navRef` scopes the query to this nav so no other `aria-current` on
   * the page can be picked up.
   *
   * The effect runs after every navigation and whenever the menu's height can
   * have changed, but the two guards make it a no-op in the ordinary case:
   * nothing happens if the list does not overflow, and nothing happens if the
   * entry is already fully inside the visible band. Scrolling only when it is
   * actually off-screen is what keeps a normal click from yanking the menu
   * under the cursor.
   *
   * `behavior: 'auto'` (never 'smooth') is deliberate: the correction has to
   * be finished by the first frame the user sees, so it reads as the position
   * the sidebar was always in, not as an animation reacting to their arrival.
   * `block: 'center'` leaves neighbouring entries visible above and below,
   * which is the context that makes the position legible.
   */
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;

    /*
     * Deferred one frame instead of measuring during the effect.
     *
     * THIS IS WHY THE CORRECTION SILENTLY DID NOTHING ON A REFRESH. Effects run
     * before the browser has painted, and on a cold load the menu is still
     * short at that instant: `user` has not arrived from AuthContext yet, so
     * `isAdmin` is false, the adminOnly entries are not rendered and the list
     * does not overflow. The `scrollHeight <= clientHeight` guard below then
     * read "nothing to correct" and returned — and because the effect only
     * watched `pathname`, it never got a second chance once the entries
     * appeared. Measuring after paint, with `isAdmin` in the dependency list,
     * is what makes the guard read the menu the user is actually looking at.
     */
    const frame = requestAnimationFrame(() => {
      const active = nav.querySelector('a[aria-current="page"]');
      if (!active) return;

      // Nothing to correct when every entry already fits.
      if (nav.scrollHeight <= nav.clientHeight) return;

      const navBox = nav.getBoundingClientRect();
      const linkBox = active.getBoundingClientRect();
      const isFullyVisible = linkBox.top >= navBox.top && linkBox.bottom <= navBox.bottom;
      if (isFullyVisible) return;

      /*
       * scrollIntoView walks up every scrollable ancestor, so on a short window
       * it can drag the document along with the nav. The sidebar is fixed and
       * the page behind it must not move, so the window offset is captured and
       * restored — the visible effect is confined to the menu.
       */
      const { scrollX, scrollY } = window;
      active.scrollIntoView({ behavior: 'auto', block: 'center' });
      window.scrollTo(scrollX, scrollY);
    });

    return () => cancelAnimationFrame(frame);
    /*
     * `isAdmin` and `collapsed` both change the menu's height — the first adds
     * entries when the session resolves, the second swaps the labelled column
     * for the icon rail — so a position measured before either settles is
     * measured against a list that no longer exists.
     */
  }, [pathname, isAdmin, collapsed]);

  // Los items adminOnly no se renderizan para manager/vendor; el backend
  // ademas protege sus endpoints con middleware role:admin.
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.adminOnly || isAdmin),
    }))
    .filter((group) => group.items.length > 0);

  return (
    /*
     * MOBILE-FIRST SIDEBAR
     * --------------------
     * Below `lg` this is an off-canvas drawer: a fixed 18rem panel parked at
     * `-translate-x-full` and slid in by `mobileOpen`. It never reserves layout
     * width on a phone, so the content column keeps the full viewport.
     *
     * From `lg` up it becomes the historic docked rail: `lg:translate-x-0`
     * pins it open and `collapsed` swaps between the 72px icon rail and the
     * 16rem labelled column.
     *
     * Every `collapsed`-driven class below is `lg:`-prefixed on purpose. The
     * rail is a desktop-only affordance, and a phone must always receive the
     * fully labelled drawer even when the user last left the desktop rail
     * collapsed.
     */
    <aside
      id="app-sidebar"
      className={`fixed inset-y-0 left-0 z-50 flex w-[18rem] max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl transition-transform duration-300 ease-in-out lg:max-w-none lg:shadow-none lg:transition-all ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full'
      } lg:translate-x-0 ${collapsed ? 'lg:w-[72px]' : 'lg:w-64'}`}
    >
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600">
          <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349M3.75 21V9.349m0 0a3.001 3.001 0 0 0 3.75-.615A2.993 2.993 0 0 0 9.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 0 0 2.25 1.016c.896 0 1.7-.393 2.25-1.015a3.001 3.001 0 0 0 3.75.614m-16.5 0a3.004 3.004 0 0 1-.621-4.72l1.189-1.19A1.5 1.5 0 0 1 5.378 3h13.243a1.5 1.5 0 0 1 1.06.44l1.19 1.189a3 3 0 0 1-.621 4.72M6.75 18h3.75a.75.75 0 0 0 .75-.75V13.5a.75.75 0 0 0-.75-.75H6.75a.75.75 0 0 0-.75.75v3.75c0 .414.336.75.75.75Z" />
          </svg>
        </div>
        <span
          className={`text-lg font-bold tracking-tight text-slate-900 transition-opacity duration-200 ${
            collapsed ? 'lg:pointer-events-none lg:w-0 lg:opacity-0' : 'opacity-100'
          }`}
        >
          Cronos
        </span>

        {/* Drawer dismissal. 44x44 hit area, mobile only — the docked rail on
            desktop is closed with the chevron in the footer instead. */}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menu"
          className="ml-auto flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 lg:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <nav ref={navRef} className="flex-1 overflow-y-auto px-3 py-4">
        {visibleGroups.map((group) => (
          <div key={group.label} className="mb-5">
            <p
              className={`mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400 ${
                collapsed ? 'lg:hidden' : ''
              }`}
            >
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    // Exact match only for entries that are a prefix of another;
                    // see exactMatchPaths above.
                    end={exactMatchPaths.has(item.path)}
                    title={collapsed ? item.label : undefined}
                    /*
                     * PREFETCH POR INTENCION (Fase 11).
                     *
                     * Apuntar el mouse a un enlace precede al clic en 200-400 ms:
                     * tiempo de sobra para traer el payload de la ruta y que el
                     * cambio de vista sea instantaneo. `onFocus` da la misma
                     * ventaja a quien navega con teclado.
                     *
                     * `prefetchRoute` solo conoce las rutas criticas (/pos y
                     * /mesas) y es idempotente: sobre cualquier otro enlace, o
                     * si el dato ya esta fresco, no hace absolutamente nada.
                     */
                    onMouseEnter={() => prefetchRoute(item.path)}
                    onFocus={() => prefetchRoute(item.path)}
                    className={({ isActive }) =>
                      `group flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-all duration-150 lg:min-h-0 lg:py-2.5 lg:text-[13px] ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700 shadow-sm shadow-indigo-100'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      } ${collapsed ? 'lg:justify-center' : ''}`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <svg
                          className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                            isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                          }`}
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.75}
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                        </svg>
                        <span
                          className={`truncate transition-opacity duration-200 ${
                            collapsed
                              ? 'lg:pointer-events-none lg:w-0 lg:overflow-hidden lg:opacity-0'
                              : 'opacity-100'
                          }`}
                        >
                          {item.label}
                        </span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="hidden border-t border-slate-100 p-3 lg:block">
        <button
          onClick={onToggle}
          aria-label={collapsed ? 'Expandir menu' : 'Colapsar menu'}
          className="flex w-full cursor-pointer items-center justify-center rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600"
        >
          <svg
            className={`h-5 w-5 transition-transform duration-300 ${collapsed ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.75}
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M18.75 19.5l-7.5-7.5 7.5-7.5m-6 15L5.25 12l7.5-7.5" />
          </svg>
        </button>
      </div>
    </aside>
  );
}
