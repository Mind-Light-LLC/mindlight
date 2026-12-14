# Tickets Feature (`src/features/tickets/`)

Public and attendee event ticketing surfaces: ticket order confirmation, attendee ticket wallet, door QR check-in, and event check-in scanner console.

## Public Barrel (`@features/tickets`)

- Route pages: `TicketOrderPage`, `TicketWalletPage`, `EventCheckInPage`, `DoorCheckInPage`
- Public event ticketing chrome consumed by `@features/events` public event detail page: `TicketingShell`, `TicketPanel`, `TicketButton`, `TicketMetric`, `StatusPill`, `formatCurrency`, `formatEventDateTime`, `ticketingTheme`
