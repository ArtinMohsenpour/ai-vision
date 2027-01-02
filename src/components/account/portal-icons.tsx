const iconPaths = {
  profile: 'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 20v-1a7 7 0 0 1 14 0v1',
  security: 'M12 22s7-3 7-10V6l-7-3-7 3v6c0 7 7 10 7 10Zm-3-10 2 2 4-4',
  verified: 'm6 12 4 4 8-8',
  arrow: 'm9 6 6 6-6 6',
  chevronDown: 'm6 9 6 6 6-6',
  back: 'm11 5-7 7 7 7m-7-7h16',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  logout: 'M10 17l5-5-5-5m5 5H3m10-8h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5',
  projects: 'M3 7h7l2 2h9v10H3zM3 7V5h7l2 2h9v2',
  products: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  requests: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  messages: 'M3 6h18v12H3zM3 7l9 6 9-6',
  external: 'M14 4h6v6m0-6-9 9M18 14v6H4V6h6',
  payments: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M7 15h4',
  invoices: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  download: 'M12 4v11m0 0-4-4m4 4 4-4M5 20h14',
  password: 'M7 11V8a5 5 0 0 1 10 0v3m-11 0h12a2 2 0 0 1 2 2v7H4v-7a2 2 0 0 1 2-2Zm6 4v2',
} as const

export function PortalIcon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name]} />
    </svg>
  )
}
