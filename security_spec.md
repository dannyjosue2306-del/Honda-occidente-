# Security Specification & Payload Audit — Honda Occidente (MotoStock)

## 1. Data Invariants
1. **Verified Identity Required**: Every read and write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **2-Tier Team RBAC**:
   - **Administradores (máx. 2)**: The bootstrapped primary admin (`dannyjosue2306@gmail.com`) and up to 1 additional member with `role == 'admin'` in `/teamMembers/{emailKey}` can create, update, delete motorcycles, append movements, and manage team members.
   - **Observadores / Invitados (máx. 5)**: Members with `role == 'viewer'` in `/teamMembers/{emailKey}` can read `/motorcycles` (for inventory and catalog views) and their own membership document, and are strictly denied reads on `/sales` and `/movements` as well as all writes.
   - **Outsiders**: Any signed-in Google user whose email is neither the bootstrapped admin nor registered in `/teamMembers/{emailKey}` is denied all reads and writes.
3. **Strict Schema & Key Whitelisting**: All writes validate `keys().hasAll(...)` and `keys().hasOnly(...)`, string `.size()` limits, numeric bounds, and `request.time` server timestamps.
4. **Protected Audit Trail & Admin Reset**: `/movements` entries cannot be updated once created (`update: if false`), and only admins may delete `/movements` during a full system reset to zero; `/sales` entries cannot be updated (only cancelled/deleted by an admin); `createdAt` and `createdBy` are immutable on all entities. `/sales` creation requires `exists()` on the referenced `/motorcycles/{motorcycleId}` and strict `YYYY-MM` `saleMonth` format. `/appConfig/{configId}` is strictly restricted to admins.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/motorcycles/moto-1`.
2. Signed-in non-team outsider reading `/motorcycles/moto-1` or `/sales/sale-1`, or signed-in `viewer` reading `/sales/sale-1`, `/movements/mov-1`, or `/appConfig/clean_start_v1`.
3. Signed-in `viewer` attempting `create` on `/motorcycles/moto-x`, `/sales/sale-x`, or `/appConfig/clean_start_v1`.
4. Signed-in `viewer` attempting `update` (`stock: 99`) on `/motorcycles/moto-1`.
5. Signed-in `viewer` attempting `delete` on `/motorcycles/moto-1`, `/sales/sale-1`, or `/movements/mov-1`.
6. Signed-in `viewer` attempting to escalate self to `role: 'admin'` in `/teamMembers/{ownEmailKey}`.
7. Unverified email (`email_verified: false`) matching admin email attempting write.
8. Admin injecting shadow field `isRoot: true` on `/motorcycles/moto-x`, `/sales/sale-x`, or `/appConfig/clean_start_v1` create.
9. Admin sending client-forged `createdAt` string instead of `request.time` on `/motorcycles/moto-x` or `/sales/sale-x`.
10. Admin writing negative `stock: -5` or oversized `brand` (> 60 chars) or invalid `saleMonth` (`"2026-13"` / `"nov"`).
11. Admin attempting to mutate `createdAt` on `/motorcycles/moto-1` update.
12. Any user attempting `update` on `/movements/mov-1` or `/sales/sale-1`, or `delete` on `/appConfig/clean_start_v1`.
