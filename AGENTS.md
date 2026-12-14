# Project architecture

- Every lead-row WhatsApp control (name, greeting button, chat icon) calls `openWhatsAppDirectChat` in `whatsappUtils`, so all share one direct-chat URL builder and normalization (domestic numbers get the country code, explicit international codes are kept); never use share or contact-picker flows there.