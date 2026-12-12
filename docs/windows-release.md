# Build the Windows release

To run the downloaded release, extract the whole ZIP and open `START_HERE.txt`. A release consumer only needs a 64-bit Windows PC and a browser.

To rebuild the release, use a clean, committed Git checkout, Node 22.12 or later, and 64-bit Python 3.14. In PowerShell at the project root:

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.lock.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build -- --mode mentor
backend\.venv\Scripts\python.exe scripts\package_windows.py ..\outputs\Sentriova_AI_Final_Windows.zip
```

Extract the resulting ZIP to a new directory. Launch it, register a sample User, sign in separately as Admin, and run a traffic spike. Check **My Alerts** and **Audit Log**. The release manifest records the source commit and Python version.

The packager includes committed source, the built site and the Windows runtime. The resulting ZIP starts with a fresh database. To keep data from an old release, stop both instances and copy its `backend/data` folder into the new release before launch. Keep that folder private because it contains demo credentials and records.
