# AYC IT Healthcare – Client Prototypes

Working prototypes built during client discovery at **AYC IT Healthcare**, a healthcare research and technical development consultancy. Each one was built in about two days, so a prospective client could click through a real product before committing to a build.

**Author:** Youssef Dessouky, Co-Founder & CTO

> The businesses in these prototypes are placeholders: "Sample Street Dental" and "Sample Compounding Pharmacy", with fake addresses and `555` phone numbers. Every page runs on sample data, and nothing is sent or stored.

## What's here

| Prototype | What it shows |
|---|---|
| [`dental-practice/site/`](dental-practice/site/) | A hash-routed static website for a family dental practice: services, insurance, an appointment-request flow that says clearly it is a request and not a booking, and accessible navigation. Includes [wireframes](dental-practice/wireframes.html). |
| [`pharmacy-app/app/`](pharmacy-app/app/) | A patient app prototype for a compounding pharmacy, inside a phone frame: medication adherence (mark doses taken, report a missed dose with a reason, weekly barriers check-in), refill requests and reminders, and pickup or shipping. A **pharmacy view** shows the same data arriving live on the staff side. Includes [wireframes](pharmacy-app/wireframes.html). |
| [`shared/`](shared/) | `wire.js` / `wire.css`: small helpers that render every wireframe from the same building blocks. |
| `index.html` | A hub page linking to every prototype, including the Meridian web build. |

The Meridian patient app has its own repository: [ayc-it-healthcare/meridian](https://github.com/ayc-it-healthcare/meridian).

## Run it

```
node serve.mjs          # http://localhost:8090/
```

No build step and no dependencies: plain HTML, CSS and JavaScript.

## Tooling

- **`capture.mjs`** drives headless Chrome through every prototype. It captures screenshots and PDF mockup boards and runs a click-through smoke test that fails the build if a flow breaks: a refill request must create an order, a check-in must send, and the pharmacy view must show live rows.
- **`build.ps1`** builds the Meridian web export, runs `capture.mjs`, and packages everything into dated zips for hosting under `/prototypes/`. It expects the Meridian repository checked out as `meridian-app` two folders up.

© 2026 AYC IT Healthcare LLC. All rights reserved.
