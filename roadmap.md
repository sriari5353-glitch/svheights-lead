# Device-aware WhatsApp Links

- [x] Route lead-name, greeting, and chat links to the app on mobile and WhatsApp Web on desktop.
- [x] Test device detection, recipient normalization, message encoding, and click isolation (25 tests pass; preview build OK).
- [ ] Verify real signed-in lead clicks and phone-app handoff — blocked: this user-managed Supabase backend cannot provide a test session, and native WhatsApp is unavailable in the sandbox.
