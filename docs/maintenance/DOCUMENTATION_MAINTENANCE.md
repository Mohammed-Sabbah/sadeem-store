# Documentation Maintenance

## When to update

Update the primary document in the same change whenever an implementation change affects:

- Routes, validation, permissions, or response contract → [API matrix](../api/API_ENDPOINTS.md) and [API overview](../api/API_OVERVIEW.md).
- Models, references, enums, indexes or transaction boundaries → [database reference](../database/DATABASE_OVERVIEW.md).
- Business behavior, status transitions, payment/refund/earnings → relevant [business document](../business/BUSINESS_RULES.md), [order/delivery lifecycle](../business/ORDER_DELIVERY_LIFECYCLE.md), or [financial rules](../business/FINANCIAL_RULES.md).
- Module ownership/call edges, providers, setup or tests → matching architecture, integration, or development document.
- A discovered defect or lasting maintainability concern → [known issues](KNOWN_ISSUES.md) or [technical debt](TECHNICAL_DEBT.md).

## How to update safely

1. Read the primary document and inspect current implementation before editing.
2. Link claims to the closest route/service/model/schema; distinguish direct evidence from inference.
3. Keep each topic in one primary location and link elsewhere instead of copying.
4. Mark unknowns explicitly; do not turn intended or planned functionality into implemented behavior.
5. Verify relative Markdown links and run `git diff --check`. For source changes, run targeted tests/build as described in [testing/deployment](../development/TESTING_DEPLOYMENT.md).

## Vocabulary

Use backend persisted names and enum casing in technical references. Distinguish OrderGroup from Order, a delivery plan leg from a DeliveryTask, and a balance field from a ledger Transaction. Date dynamic claims with repository evidence; never record local secret values.
