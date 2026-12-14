import React from 'react';

const REAL_LOGO_PATHS: Record<string, { src: string; alt: string }> = {
  plaid: { src: '/logos/integrations/plaid.svg', alt: 'Plaid' },
  quickbooks: { src: '/logos/integrations/quickbooks.svg', alt: 'QuickBooks' },
  givebutter: { src: '/logos/integrations/givebutter-crm.svg', alt: 'Givebutter' },
  stripe: { src: '/logos/integrations/stripe.svg', alt: 'Stripe' },
  submittable: { src: '/logos/integrations/submittable.svg', alt: 'Submittable' },
  gdrive: { src: '/logos/integrations/googledrive.svg', alt: 'Google Drive' },
  eventbrite: { src: '/logos/integrations/eventbrite.svg', alt: 'Eventbrite' },
  blackbaud: { src: '/images/crm-logos/blackbaud.png', alt: 'Blackbaud' },
  bloomerang: { src: '/images/crm-logos/bloomerang.png', alt: 'Bloomerang' },
  donorperfect: { src: '/images/crm-logos/donorperfect.png', alt: 'DonorPerfect' },
  kindful: { src: '/images/crm-logos/kindful.png', alt: 'Kindful' },
  neoncrm: { src: '/images/crm-logos/neoncrm.png', alt: 'Neon CRM' },
  littlegreenlight: { src: '/images/crm-logos/littlegreenlight.png', alt: 'Little Green Light' },
  foundant: { src: '/logos/integrations/foundant.svg', alt: 'Foundant' },
  salesforce: { src: '/logos/integrations/salesforce.svg', alt: 'Salesforce' },
  fluxx: { src: '/logos/integrations/instrumentl.svg', alt: 'Instrumentl' },
  benevity: { src: '/logos/integrations/zeffy.svg', alt: 'Zeffy' },
  candid: { src: '/logos/integrations/candid.svg', alt: 'Candid' },
  dropbox: { src: '/logos/integrations/dropbox.svg', alt: 'Dropbox' },
  notion: { src: '/logos/integrations/notion.svg', alt: 'Notion' },
  billcom: { src: '/logos/integrations/billcom.svg', alt: 'Bill.com' },
  ramp: { src: '/logos/integrations/ramp.svg', alt: 'Ramp' },
  xero: { src: '/logos/integrations/xero.svg', alt: 'Xero' },
  gusto: { src: '/logos/integrations/gusto.svg', alt: 'Gusto' },
  mailchimp: { src: '/logos/integrations/mailchimp.svg', alt: 'Mailchimp' },
  classy: { src: '/logos/integrations/classy.svg', alt: 'Classy' },
  donorbox: { src: '/logos/integrations/donorbox.svg', alt: 'Donorbox' },
  slack: { src: '/logos/integrations/slack.svg', alt: 'Slack' },
  zoom: { src: '/logos/integrations/zoom.svg', alt: 'Zoom' },
  hubspot: { src: '/logos/integrations/hubspot.svg', alt: 'HubSpot' },
  airtable: { src: '/logos/integrations/airtable.svg', alt: 'Airtable' },
  asana: { src: '/logos/integrations/asana.svg', alt: 'Asana' },
  monday: { src: '/logos/integrations/monday.svg', alt: 'Monday.com' },
  docusign: { src: '/logos/integrations/docusign.svg', alt: 'DocuSign' },
  paypal: { src: '/logos/integrations/paypal.svg', alt: 'PayPal' },
  square: { src: '/logos/integrations/square.svg', alt: 'Square' },
  sageintacct: { src: '/logos/integrations/sageintacct.svg', alt: 'Sage Intacct' },
  expensify: { src: '/logos/integrations/expensify.svg', alt: 'Expensify' },
  googleforms: { src: '/logos/integrations/googleforms.svg', alt: 'Google Forms' },
  jotform: { src: '/logos/integrations/jotform.svg', alt: 'Jotform' },
  typeform: { src: '/logos/integrations/typeform.svg', alt: 'Typeform' },
  twilio: { src: '/logos/integrations/twilio.svg', alt: 'Twilio' },
  msteams: { src: '/logos/integrations/msteams.svg', alt: 'Microsoft Teams' },
  brevo: { src: '/logos/integrations/brevo.svg', alt: 'Brevo' },
};

export function IntegrationBrandMark({ id }: { id: string }): JSX.Element {
  const realAsset = REAL_LOGO_PATHS[id];
  if (realAsset) {
    return (
      <img
        src={realAsset.src}
        alt={realAsset.alt}
        loading="lazy"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
        }}
      />
    );
  }

  if (id === 'apple-wallet') {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="4" width="20" height="16" rx="4.5" fill="#18181b" />
        <rect x="4" y="6.2" width="16" height="2.8" rx="1.2" fill="#38bdf8" />
        <rect x="4" y="9.4" width="16" height="2.8" rx="1.2" fill="#fbbf24" />
        <rect x="4" y="12.6" width="16" height="2.8" rx="1.2" fill="#34d399" />
      </svg>
    );
  }

  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#34c759" />
      <path
        d="M12 6.8c-3.2 0-5.8 2.1-5.8 4.8 0 1.4.7 2.7 1.9 3.6l-.7 2.4 2.5-1.1c.6.2 1.4.3 2.1.3 3.2 0 5.8-2.1 5.8-4.8S15.2 6.8 12 6.8Z"
        fill="#ffffff"
      />
    </svg>
  );
}
