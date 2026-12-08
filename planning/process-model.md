# Selected process model: Incremental

From the CCA report, section 3.

We selected the **Incremental Model**. The common requirements and planning are done once at the start, and then the system is built in three increments. Each increment goes through design, coding and testing, and gives a working part of the portal.

![Figure 1: Incremental model followed for the project](figures/incremental-model.png)

## Increments

| Increment | Features delivered | Weeks | GitHub milestone |
|---|---|---|---|
| Increment 1 | Login and roles, site register with QR code, health log form with photo upload, log history | Week 4–5 | [M3](https://github.com/shutupzunaira/Drainage-management-system/milestone/3) |
| Increment 2 | Health score, site status, automatic complaints, assignment, status updates, 48-hour escalation, email alerts | Week 5–6 | [M4](https://github.com/shutupzunaira/Drainage-management-system/milestone/4) |
| Increment 3 | Dashboard, campus map, monthly reports, repeat problem list | Week 6–7 | [M5](https://github.com/shutupzunaira/Drainage-management-system/milestone/5) |

## Justification

- The main requirements are clear from our Environmental Science project review, so planning can be done at the start.
- Some details like the scoring rule and escalation time may change after the volunteers use the portal. Feedback from each increment can be used in the next one.
- A working part of the portal (log entry) is ready early and can be shown during the reviews.
- Each increment is small, so a four member team can finish and test it along with other subjects.
- Risk is lower than Waterfall because problems are found after each increment instead of at the end.

## Comparison with other process models

| Model | Why it was not selected / selected |
|---|---|
| Waterfall | Needs all requirements fixed at the start. No working version until the end, and changes are costly. |
| Prototyping | Useful when requirements are unclear. Our requirements are mostly clear, and a throwaway prototype wastes time. |
| Spiral | Good for large, high risk projects. Too heavy for a small 8 week student project. |
| Agile / Scrum | Needs daily stand-ups, a product owner and short sprints. Hard to follow for a student team with classes and exams. |
| **Incremental (selected)** | Planned start, working parts delivered early, and room for small changes after each increment. |
