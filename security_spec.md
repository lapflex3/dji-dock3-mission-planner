# AeroOps Security Specification

## 1. Data Invariants
- A Mission must always have a `creatorId` matching the user who created it.
- Telemetry logs are system-generated (simulated) and immutable for users.
- User profiles can only be managed by the user themselves or an admin.
- Drones can only be updated with valid telemetry or by authorized pilots.

## 2. The "Dirty Dozen" Payloads (Red Team Test Scenarios)
1. **Identity Spoofing**: Attempt to create a mission for another user.
2. **Privilege Escalation**: User tries to set their own `role` to 'admin'.
3. **Invalid ID**: Document ID with junk characters.
4. **Field Poisoning**: Mission update with unrecognized fields.
5. **State Shortcutting**: Updating mission status from 'draft' directly to 'completed'.
6. **Immutable Field Attack**: Attempting to change a mission's `creatorId`.
7. **Type Poisoning**: Sending a string for a latitude field.
8. **Size Attack**: Sending a 1MB string in a name field.
9. **Orphaned Writes**: Creating a mission with a non-existent `droneId`.
10. **PII Leak**: Non-owner trying to read a user's private email.
11. **Query Scraping**: Attempt to list all missions from all users without filtering.
12. **Time Spoofing**: Sending a fake `createdAt` timestamp.

## 3. Deployment Plan
- All `list` operations must match the `request.auth.uid`.
- Strict validation helpers for every entity.
- Default deny everything.
