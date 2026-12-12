import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const root=path.resolve('..');
const patterns=[
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /sb_secret_[A-Za-z0-9_-]{20,}/,
  /gh[pousr]_[A-Za-z0-9]{30,}/,
];
const files=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const findings=[];let scanned=0;
for(const file of files){
  if(/\.(png|gif|webp|zip|pdf)$/i.test(file))continue;
  const text=await fs.readFile(path.join(root,file),'utf8');scanned++;
  if(patterns.some(p=>p.test(text)))findings.push({file,issue:'Known credential pattern; inspect privately.'});
}
const history=execFileSync('git',['log','--all','-p'],{cwd:root,encoding:'utf8',maxBuffer:20*1024*1024});
if(patterns.some(p=>p.test(history)))findings.push({file:'Git history',issue:'Known credential pattern; inspect privately.'});
const report={timestamp:new Date().toISOString(),status:findings.length?'FAIL':'PASS',filesScanned:scanned,historyScanned:true,findings,scope:'Known AWS, private-key, Supabase secret and GitHub token patterns only. Not an exhaustive credential or vulnerability audit.'};
await fs.writeFile(path.join(root,'docs/secret-scan.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({status:report.status,filesScanned:scanned,findings:findings.length}));if(findings.length)process.exitCode=1;
