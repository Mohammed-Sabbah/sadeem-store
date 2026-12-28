# Sadeem Project Knowledge Base

This documentation is a source-linked description of the current implementation, not a statement of intended product design. Confirm every consequential detail against the linked code before changing it. `UNKNOWN` means repository evidence did not establish the fact; `NOT IMPLEMENTED` means no active implementation was found in the inspected code.

See [Coupons and influencer earnings](business/COUPONS.md) for checkout, accounting, indexes, rollout and verification.

## Start here

| Topic | Primary reference |
|---|---|
| Product purpose, roles, boundaries | [System overview](architecture/SYSTEM_OVERVIEW.md) |
| Runtime architecture and request flow | [Architecture](architecture/ARCHITECTURE.md) |
| Repository map and module registry | [Project structure](architecture/PROJECT_STRUCTURE.md) |
| Cross-module call/dependency edges | [Module dependencies](architecture/MODULE_DEPENDENCIES.md) |
| Mongo models, relations, indexes | [Database overview](database/DATABASE_OVERVIEW.md) |
| Verified rules by domain | [Business rules](business/BUSINESS_RULES.md) |
| Checkout, order, and delivery states | [Order and delivery workflow](business/ORDER_DELIVERY_LIFECYCLE.md) |
| Restaurant scheduling, payment recovery and dispatch | [Scheduled orders](business/SCHEDULED_ORDERS.md) |
| Balances, commissions, refunds, payouts | [Financial rules](business/FINANCIAL_RULES.md) |
| Route registration and authorization | [API endpoints](api/API_ENDPOINTS.md) |
| API conventions and limits | [API overview](api/API_OVERVIEW.md) |
| Providers and storage | [External services](integrations/EXTERNAL_SERVICES.md) |
| Product image implementation and rollout | [Product images](development/PRODUCT_IMAGES.md) |
| Local setup and configuration | [Development setup](development/DEVELOPMENT_SETUP.md) |
| Tests and deployment evidence | [Testing and deployment](development/TESTING_DEPLOYMENT.md) |
| Evidence-backed decisions/observations | [Architectural decisions](decisions/ARCHITECTURAL_DECISIONS.md) |
| Verified runtime/product discrepancies | [Known issues](maintenance/KNOWN_ISSUES.md) |
| Maintainability risks | [Technical debt](maintenance/TECHNICAL_DEBT.md) |
| Updating this knowledge base | [Documentation maintenance](maintenance/DOCUMENTATION_MAINTENANCE.md) |

## Source-of-truth hierarchy

1. Active route registration and current handlers/services/models/schemas.
2. Tests that execute the current code.
3. Current documentation that cites those sources.
4. Historical notes, UI copy, and old API examples (context only).

The older [backend API draft](../backend/docs/API_DOCS.md) is retained for historical delivery/product detail. It contains statements contradicted by current routes and is not an authoritative contract.

## Scope and verification

The repository is a two-package monorepo. The backend is CommonJS JavaScript with Express 4 and Mongoose 8. The frontend is TypeScript/React with Next.js App Router. A [manual local category migration](development/TESTING_DEPLOYMENT.md#local-category-migration) is available. The [Node entry point](../backend/index.js) runs payment maintenance, deferred restaurant dispatch and optional merchant, driver and customer Web Push dispatch. The backend runs focused tests with `npm test`. The frontend has selected test files and runs them directly with Node. Deployment topology and production environment values are UNKNOWN. See [testing and deployment](development/TESTING_DEPLOYMENT.md).
