# Open Questions

| Item | Blocking? | Owner |
|---|---|---|
| Confirm production font delivery: self-host SIL OFL 1.1 `Bricolage Grotesque`, `IBM Plex Sans`, `Noto Sans Bengali`, and `IBM Plex Mono` under `public/fonts/` (recommended for Bangladesh bandwidth reliability) vs Google Fonts CDN, and archive exact license files | yes | Tutul / dev team |
| Implement Supabase Edge Function (`admin-create-user` / service-role wrapper) for `/admin` `+ Add / Invite User` **"Create User Now"** mode with temporary password, plus inline new-property creation + `property_members` linking in one atomic call | yes | dev team |
| Review `supabase/schema.sql` constraints before `/admin` Users rollout: `property_invites.role` currently allows `('manager', 'caretaker')` (`schema.sql:83`) — add `'owner'` if inviting property owners directly via invite token; `properties.plan_name` allows `('free', 'starter', 'pro', 'enterprise')` (`schema.sql:56`) — align with `'building'` (`৳35/room/mo`, `৳199` floor) or map cleanly | yes | dev team / Tutul |
| Configure manual transactional email / SMTP (Resend) in Supabase Auth for signup verification, forgot-password reset, and `/admin` email invites | yes | Tutul / dev team |
| Confirm whether per-room pricing (`3` rooms free, `4–5` rooms `৳199/mo` floor, `6+` rooms `৳35/room/mo`) remains manually enforced via Super Admin `room_limit` & `subscription_ends_at` in v1 or also surfaces a live usage/renewal banner inside `settings-hub.html` / `rooms-management.html` | no | Tutul / client |
| Measure and verify `#B8D4E6` on `#18264E` (`--color-rail-muted`) and audit `36px` `.rf-btn--sm` / `20px` `?` inline trigger touch hit-areas on `360px` viewports during final QA | no | dev team |
