### Description

<!-- A clear description of what the pull request does, use present tense, use list format if necessary -->

### Link to issue or ticket

<!-- Include a link to the issue this pull request addresses, if applicable -->

### Steps to QA

<!-- Include steps to test and verify the changes made in this pull request -->

### Screenshots

<!-- Include screenshots to help explain the changes made if this is a UI change -->

### Checklist

<!-- Tick every box that applies. Leave a short note next to any box you can't tick. -->

**Quality gates**

- [ ] `npm run lint` passes
- [ ] `npm run check-types` passes
- [ ] `npm run format:check` passes
- [ ] `npm test` passes, and new logic has unit tests
- [ ] `npm run build` passes

**Code & conventions**

- [ ] Request/response shapes live in `packages/contracts` (no inline DTOs in `apps/api` or `apps/web`)
- [ ] Every endpoint validates its input with Zod (`ZodValidationPipe`)
- [ ] No `console.log`, dead code or commented-out blocks left behind
- [ ] `apps/web/components/ui/` files were not hand-edited (shadcn CLI only)

**Multi-tenancy & security**

- [ ] Every owner-portal query and tenant job is scoped by `restaurantId`
- [ ] Role checks consider the user's role in the active tenant
- [ ] Embeddings / vector searches and BullMQ jobs carry and apply the tenant context
- [ ] No secrets or `.env` files committed; new env vars added to `.env.example`

**Database**

- [ ] Schema changes come with a migration created by `npm run db:migrate -- --name <change>`; hand-written SQL only for what Prisma can't express, flagged in the description
- [ ] Seed data updated if needed

**Docs & review**

- [ ] Architecture document updated (ERD, API contract, AI integration, data privacy) if affected
- [ ] `CLAUDE.md` updated (feature status row, rules, env vars, commands), and `docs/schema-logic.md` for schema changes
- [ ] Branch is up to date with `main` and targets `main`
- [ ] At least one teammate has been requested as reviewer
