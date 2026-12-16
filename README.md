# Sentriova AI

**Solo project by [Akula Syam Sunder](https://github.com/Sunder013)**

[Watch the 70-second demo](https://github.com/Sunder013/front_end_project/raw/refs/heads/main/docs/Sentriova_Author.mp4) · [Original repository](https://github.com/Sunder013/front_end_project)

© 2026 Akula Syam Sunder. All rights reserved. You may run this project for personal review or course evaluation. See [LICENSE](LICENSE) for reuse restrictions.

Sentriova AI is a web app that shows how a team can spot unusual website activity and decide what to do next.

Imagine an online store suddenly gets ten times its usual traffic. A flash sale could explain it. The site could also be having trouble. **Sentriova flags the change and gives a person the final decision.**

The demo uses simulated traffic. You can try different scenarios without affecting a real website.

![Sentriova AI dashboard showing traffic and response times](docs/screenshots/admin-1440-dark.png)

## How it works

```mermaid
flowchart TD
    A([Sign in]) --> B[View dashboard]
    B --> C[Admin simulates traffic]
    C --> D{AI spots unusual activity?}
    D -->|No| B
    D -->|Yes| E[Show alert]
    E --> F[Admin approves or rejects the suggested action]
    F --> G[Save decision and reason]
```


1. **Monitor.** The dashboard shows how many requests arrive, how long the site takes to respond, how often requests fail and how many login attempts fail.
2. **Detect.** A machine learning model looks for unusual combinations of these numbers. An alert means something deserves a closer look. It does not prove an attack.
3. **Review.** An admin opens the incident, checks what changed and approves or rejects the suggested response with a reason.
4. **Record.** The Audit Log keeps a history of decisions so the team can review them later.

## Try the demo in two browsers

Use one browser for the **User** and a different browser for the **Admin** so both stay signed in.

| Step | What to show |
| --- | --- |
| 1. Create an account | Register with a sample email such as `student@example.test` and a password of at least 8 characters. Open **My Alerts**. |
| 2. Sign in as Admin | Open the same local address in the second browser. Run `Open_Admin_Login.cmd` privately to get the generated login details. Sign in and open **Users** to see the new account. |
| 3. Create a traffic spike | Show the normal dashboard first. Open **Demo Control**, run a traffic spike and compare the graph before and after. |
| 4. Make a decision | Open the incident, explain what changed and give a reason for approving or rejecting the suggested response. |
| 5. Check the result | Show the decision in **Audit Log**, then return to the User's **My Alerts** page to show the user view. |

You can also simulate a slow website or repeated failed logins.

![Recorded demo showing an incident review and the audit log](docs/demo-flow.gif)

## What each part does

| Technology | Role |
| --- | --- |
| React and Vite | Display the dashboard, charts, forms and separate User and Admin views. |
| Python and FastAPI | Handle sign-in, permissions and incident decisions. |
| scikit-learn | Use a model called Isolation Forest to spot unusual activity in simulated data. |
| SQLite | Save accounts, alerts and decisions on the local computer. |

## Run on Windows

**Already have the prepared Windows demo?** Double-click `Start_Sentriova.cmd` and keep the launcher open during the demo.

**Downloaded the source from GitHub?** Install Python 3.14 and Node.js 24. Open Command Prompt in the project folder and run these commands once. The first setup needs internet access.

```bat
py -3.14 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.lock.txt
cd frontend
npm ci
set VITE_OFFLINE_WORKSPACE=true
npm run build
cd ..
Start_Sentriova.cmd
```

If the browser does not open, copy the address shown in the launcher. For future sessions, run `Start_Sentriova.cmd` again.

The local demo needs no cloud account. For optional hosting with Supabase, see the [hosting guide](docs/hosting.md).
