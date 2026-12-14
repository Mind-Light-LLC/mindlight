import type { ReactNode } from 'react';

export interface AuctionEventLite {
  id: string;
  title: string;
}

export interface AuctionItemFormState {
  title: string;
  value: string;
  startingBid: string;
  donor: string;
  status: string;
  image: string;
  eventId: string;
}

export interface AuctionItem extends AuctionItemFormState {
  id: string;
  currentBid?: string;
  bids?: number;
  purchaser?: string;
}

export interface AuctionSubsectionProps {
  events?: AuctionEventLite[];
  auctionItems?: AuctionItem[];
  nonprofitId?: string | null;
  /** Open this night's cart after creating a gala or auction. */
  focusEventId?: string | null;
}

export interface AuctionModalProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
}

export interface ItemFormProps {
  initialData?: AuctionItem | null;
  onSave: (data: AuctionItemFormState) => void;
  onCancel: () => void;
  events?: AuctionEventLite[];
  defaultEventId?: string;
  /** Required to store a photo: the upload contract scopes storage by org. */
  nonprofitId?: string | null;
}

export interface DeleteConfirmProps {
  item: AuctionItem | null;
  onConfirm: (item: AuctionItem) => void;
  onCancel: () => void;
}

export interface ActionMenuProps {
  onEdit: () => void;
  onDelete: () => void;
  onReturnToCatalog?: () => void;
}

export interface AuctionItemCardProps {
  item: AuctionItem;
  onEdit: (item: AuctionItem) => void;
  onDelete: (item: AuctionItem) => void;
  onReturnToCatalog?: (item: AuctionItem) => void;
  events?: AuctionEventLite[];
}
