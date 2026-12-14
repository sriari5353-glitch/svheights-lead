# Project architecture

- Every lead-row WhatsApp control (name, greeting button, chat icon) is a real `<a>` spread with `getWhatsAppLinkProps` from `whatsappUtils`, so all share one click-to-chat URL builder and normalization (domestic numbers get the country code, explicit international codes are kept); never use `window.open`, share or contact-picker flows there, because script-opened tabs are popup-blocked and miss the app handoff on phones and tablets.
- Resolve WhatsApp destinations centrally by device: desktop uses WhatsApp Web, mobile (including desktop-mode iPads) uses the native app scheme with same-window anchors; this bypasses the intermediate landing page without dropping recipient or message parameters.
