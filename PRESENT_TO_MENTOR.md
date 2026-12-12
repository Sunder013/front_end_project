# Sentriova AI presentation

Open `Start_Sentriova.cmd` and keep the launcher running. The site and API share the address printed in that window. Open `Open_Admin_Login.cmd` after the first launch to find the local administrator sign-in.

1. **Show the landing page.** Introduce Sentriova AI as an application security monitoring and incident response workspace. The hero video plays locally.
2. **Create a User account.** Enter a sample address such as `student@example.test`, a name and a password of at least eight characters. Keep that browser signed in on **My Alerts**.
3. **Open the Admin workspace.** In a second browser, open the exact same address and sign in with the generated administrator credentials. Open **Users** and search for the sample email.
4. **Demonstrate detection and review.** In Admin, open **Demo Control** and run a traffic spike. Point to the **Model prediction** in the incident. The same incident appears under **My Alerts** for the most recently registered User. Approve or deny the suggested response with a reason and show the decision in **Audit Log**.
5. **Explain the architecture.** React sends requests to the Python/FastAPI server. SQLite stores accounts and history. IsolationForest scores synthetic readings. The Admin authorizes simulated responses and the API enforces roles.

To demonstrate a second decision, deny a simulated response and select **Re-verify Incident** in the same investigation panel. With an active reading, select **Request Approval Again** and review the newly pending request. The original denial and the new request appear in **Audit Log**. To show recovery, deny a response, reset the simulation from **Demo Control**, then reopen the denied incident and re-verify it. The panel reports **No action needed**. Readings more than five minutes old are shown as unavailable for retry.

On **Overview**, the small teal dot makes one clockwise lap of the Detection engine graphic every six seconds for both Admin and User. With the Windows reduced-motion preference enabled, the dot stays still.

Close with the scope of the presentation. It uses real account storage and model inference with synthetic monitoring data and simulated responses. It runs on the laptop without email delivery or internet. The source also retains the optional hosted Supabase setup in `docs/cloud-setup.md`.
