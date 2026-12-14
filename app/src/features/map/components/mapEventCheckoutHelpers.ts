export interface TicketType {
  id: string;
  name: string;
  price: number;
  description?: string | null;
  capacity?: number | null;
}

export interface EventData {
  id: string;
  title: string;
  description?: string | null;
  event_date: string;
  location?: string | null;
  event_type?: string | null;
  max_capacity?: number | null;
  nonprofit_id?: string;
  nonprofits?: {
    id: string;
    name: string;
    logo_url?: string | null;
    verification_status?: string | null;
  } | null;
}

export function formatEventDate(isoDate?: string): string {
  if (!isoDate) return '';
  try {
    const d = new Date(isoDate);
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return isoDate;
  }
}

export function formatEventTime(isoDate?: string): string {
  if (!isoDate) return '';
  try {
    const d = new Date(isoDate);
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function downloadIcsCalendar(
  event: Pick<EventData, 'title' | 'description' | 'location' | 'event_date'>,
): void {
  const start = new Date(event.event_date);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000); // 2 hours default
  const formatIcsTime = (d: Date) => d.toISOString().replace(/-|:|\.\d+/g, '');
  const icsContent = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Mind Light//Events//EN\r\nBEGIN:VEVENT\r\nSUMMARY:${event.title}\r\nDESCRIPTION:${event.description || ''}\r\nLOCATION:${event.location || ''}\r\nDTSTART:${formatIcsTime(start)}\r\nDTEND:${formatIcsTime(end)}\r\nSTATUS:CONFIRMED\r\nEND:VEVENT\r\nEND:VCALENDAR`;

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${event.title.replace(/\s+/g, '_')}.ics`;
  link.click();
}
