# Portfolio Screenshots Directory

This directory stores verified, sanitized screenshots for the main [README.md](../../README.md).

## Planned Screenshot Files

Capture clean UI screenshots from a development or staging build using synthetic/demo data and save them here with exact lowercase filenames:

| Filename | Application | Screen / Flow |
|---|---|---|
| `customer-home.png` | Customer App (`apps/user-app`) | Home catalog, service categories, and store/ride entry points |
| `customer-tracking.png` | Customer App (`apps/user-app`) | Live delivery or ride map tracking and status timeline |
| `rider-dispatch.png` | Rider App (`apps/rider-app`) | Active assignment view, pickup/drop navigation, and status controls |
| `admin-dashboard.png` | Admin Control Center (`apps/admin-app`) | Operations dashboard, dispatch monitoring, and catalog management |

## Sanitization Checklist Before Committing Images

Before adding any `.png` or `.webp` file to `docs/images/`, confirm the screenshot contains **zero** sensitive or production information:

- [ ] No real customer names, phone numbers, email addresses, or home addresses
- [ ] No real rider PII, license details, or live GPS traces tied to real individuals
- [ ] No real UPI VPAs, payment transaction IDs, or client business revenue figures
- [ ] No API keys, Firebase project IDs, debug banners with credentials, or internal URLs
- [ ] Captured using demo/staging records only

## Embedding Screenshots in the Root README

Once screenshots are added here and committed, add them to the **Application Screenshots** section in [../../README.md](../../README.md) using relative GitHub Markdown paths:

```markdown
| Customer App | Rider Fleet App | Admin Control Center |
| :---: | :---: | :---: |
| ![Customer App Home](docs/images/customer-home.png) | ![Rider App Dispatch](docs/images/rider-dispatch.png) | ![Admin Control Center](docs/images/admin-dashboard.png) |
```
