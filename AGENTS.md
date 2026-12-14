# Project architecture

- Every WhatsApp chat (lead name, greeting button, chat icon, bulk and scheduled sends) builds its address with `buildWhatsAppChatUrl` in `whatsappUtils`, and lead-row controls are `<a>` elements spread with `getWhatsAppLinkProps`, whose click runs the shared `openDirectWhatsApp`; one path keeps number handling and the destination identical everywhere.
- WhatsApp numbers are the saved lead phone with non-digits removed and nothing else: no country code is added, replaced or inferred, because the user requires the exact saved number; never use share or contact-picker flows.
- The WhatsApp address depends on the device and is chosen only inside `whatsappUtils` (`isWhatsAppMobileDevice`): phones and tablets get the `wa.me` app link and the tapped `<a>` navigates natively (no `preventDefault`, no `window.open`), computers keep `api.whatsapp.com/send` in a new tab; a scripted popup on Android can be blocked or leave an empty tab instead of opening the app.
