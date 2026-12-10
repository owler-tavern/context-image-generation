import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';

// Opt-in release-mechanics helper. Writes only a NEW disposable clone and evidence.
const baseline='560afbfb63e38d28e0d2fc995c732b1ac24dea05';
const main='23d82eca5b175c19efc013ab1ccae6153701a50e';
const remote='https://github.com/owler-tavern/context-image-generation.git';
const root=process.cwd();
const artifact=path.resolve(process.argv[2] || 'C:/Users/sarat/.codex/visualizations/2026/12/08/01a256ad-2fcd-7d42-97b3-af0e60b0d105/v3-validation/release');
const allowedArtifact=path.resolve('C:/Users/sarat/.codex/visualizations/2026/12/08/01a256ad-2fcd-7d42-97b3-af0e60b0d105/v3-validation/release');
assert.ok(artifact===allowedArtifact || artifact.startsWith(allowedArtifact+path.sep),'Clone and evidence must stay under assigned release artifact root');
const clone=path.join(artifact,'full-remote-clone');
const commands=[];
function git(args,cwd=root){
  const start=performance.now();
  const result=spawnSync('git',args,{cwd,encoding:'utf8',maxBuffer:32*1024*1024,windowsHide:true});
  const entry={cwd,args,exit:result.status,ms:performance.now()-start,stdout:result.stdout||'',stderr:result.stderr||''};commands.push(entry);
  if(result.error || result.status!==0) throw new Error(`git ${args.join(' ')} failed: ${result.error?.message || entry.stderr}`);
  return entry.stdout.trim();
}
async function inventory(dir,omitGit=false){
  const files=[];
  async function walk(current){for(const entry of await readdir(current,{withFileTypes:true})){
    if(omitGit && current===dir && entry.name==='.git')continue;
    const full=path.join(current,entry.name);
    if(entry.isDirectory()) await walk(full);
    else {const info=await stat(full);files.push({path:path.relative(dir,full).replaceAll('\\','/'),bytes:info.size});}
  }}
  await walk(dir);return {files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0),entries:files};
}
function zipEntries(buffer){
  let end=-1;for(let i=buffer.length-22;i>=Math.max(0,buffer.length-65557);i--)if(buffer.readUInt32LE(i)===0x06054b50){end=i;break;}
  assert.ok(end>=0,'ZIP end directory');const count=buffer.readUInt16LE(end+10);let pos=buffer.readUInt32LE(end+16);const entries=[];
  for(let i=0;i<count;i++){
    assert.equal(buffer.readUInt32LE(pos),0x02014b50);const method=buffer.readUInt16LE(pos+10),compressed=buffer.readUInt32LE(pos+20),bytes=buffer.readUInt32LE(pos+24);
    const nameBytes=buffer.readUInt16LE(pos+28),extra=buffer.readUInt16LE(pos+30),comment=buffer.readUInt16LE(pos+32),offset=buffer.readUInt32LE(pos+42);
    const name=buffer.subarray(pos+46,pos+46+nameBytes).toString('utf8');
    const dataStart=offset+30+buffer.readUInt16LE(offset+26)+buffer.readUInt16LE(offset+28);const payload=buffer.subarray(dataStart,dataStart+compressed);
    assert.ok(method===0 || method===8,'Supported ZIP compression');const content=method===8?inflateRawSync(payload):payload;
    assert.equal(content.length,bytes,`Decompressed size: ${name}`);
    entries.push({name,compressed,bytes,content});pos+=46+nameBytes+extra+comment;
  }return entries;
}
const rootBefore={head:git(['rev-parse','HEAD']),refs:git(['show-ref']),main:git(['rev-parse','refs/heads/main'])};
assert.equal(rootBefore.head,baseline);assert.equal(rootBefore.main,main);
await mkdir(artifact,{recursive:true});
try{await stat(clone);throw new Error('Refusing to reuse existing scratch clone');}catch(error){if(error.code!=='ENOENT')throw error;}
let report;
try{
  const remoteBefore=git(['ls-remote','--heads','--tags',remote]);
  git(['clone',remote,clone],artifact); // Default full HTTPS clone: no local shortcut, depth, filter, or alternates.
  const initial={head:git(['rev-parse','HEAD'],clone),branch:git(['branch','--show-current'],clone),git:await inventory(path.join(clone,'.git')),checkout:await inventory(clone,true)};
  assert.equal(initial.head,main);
  assert.equal(git(['rev-parse','--is-shallow-repository'],clone),'false');
  let alternates=false;try{await stat(path.join(clone,'.git/objects/info/alternates'));alternates=true;}catch(error){if(error.code!=='ENOENT')throw error;}assert.equal(alternates,false);
  git(['checkout','v3'],clone);assert.equal(git(['rev-parse','HEAD'],clone),baseline);
  const tree=git(['rev-parse',`${baseline}^{tree}`],clone);
  const beforeSimulation={head:baseline,tree,git:await inventory(path.join(clone,'.git')),checkout:await inventory(clone,true),objects:git(['count-objects','-v'],clone)};
  const archiveFile=path.join(artifact,'candidate-560afbf.zip');git(['-c','core.autocrlf=false','archive','--format=zip',`--output=${archiveFile}`,baseline],clone);
  const archiveBuffer=await readFile(archiveFile);const entries=zipEntries(archiveBuffer);const files=entries.filter(e=>!e.name.endsWith('/'));const archiveMap=new Map(files.map(e=>[e.name,e]));
  assert.equal(new Set(entries.map(e=>e.name)).size,entries.length,'No duplicate ZIP paths');
  for(const entry of entries){assert.ok(!entry.name.startsWith('/')&&!entry.name.split('/').includes('..'));assert.ok(!/(^|\/)(?:\.git|test|tests|node_modules|\.github)(?:\/|$)/i.test(entry.name),`Excluded developer path: ${entry.name}`);assert.ok(!/(^|\/)(?:\.env(?:\..*)?|\.npmrc|\.netrc|credentials\.json|id_rsa|id_ed25519)$|\.(?:pem|p12|pfx|key)$/i.test(entry.name),`No secret-bearing filename: ${entry.name}`);}
  for(const absent of ['AGENTS.md','package.json','package-lock.json','playwright.config.js','.gitattributes','.gitignore'])assert.ok(!archiveMap.has(absent),`Export-ignore: ${absent}`);
  const baselineFiles=new Map(git(['ls-tree','-r',baseline],clone).split('\n').map(line=>{const [metadata,name]=line.split('\t');return [name,metadata.split(' ')[2]];}));
  for(const file of files){const hash=createHash('sha1').update('blob '+file.content.length+'\0').update(file.content).digest('hex');assert.equal(hash,baselineFiles.get(file.name),'ZIP file matches exact baseline blob: '+file.name);}
  const suspicious=[];for(const file of files){if(/\.(?:js|mjs|json|md|html|css|yml|yaml|txt)$/i.test(file.name) && /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9]{32,}/.test(file.content.toString('utf8')))suspicious.push(file.name);}assert.deepEqual(suspicious,[],'No high-confidence credential patterns in ZIP text files');
  const manifest=JSON.parse(archiveMap.get('manifest.json').content.toString());const visited=new Set(),hostImports=new Set(),dependencies=[];
  const queue=[manifest.js];while(queue.length){const name=queue.shift();if(visited.has(name))continue;visited.add(name);assert.ok(archiveMap.has(name),`Runtime module present: ${name}`);
    const source=archiveMap.get(name).content.toString('utf8');const patterns=[/\b(?:import|export)\s+(?:[^'";]*?\s+from\s*)?['"]([^'"]+)['"]/g,/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];
    for(const pattern of patterns)for(const match of source.matchAll(pattern)){const specifier=match[1];if(!specifier.startsWith('.')){hostImports.add(specifier);continue;}const target=path.posix.normalize(path.posix.join(path.posix.dirname(name),specifier));if(target.startsWith('../'))hostImports.add(specifier);else{dependencies.push({from:name,to:target});queue.push(target);}}
  }
  for(const name of [manifest.css,'settings.html'])assert.ok(archiveMap.has(name),`Runtime resource present: ${name}`);
  assert.ok(archiveMap.get(manifest.js).content.toString().includes('/settings.html`'),'Entrypoint settings fetch verified');
  const styles=new Set(),cssQueue=[manifest.css];while(cssQueue.length){const name=cssQueue.shift();if(styles.has(name))continue;styles.add(name);assert.ok(archiveMap.has(name),'Runtime stylesheet present: '+name);
    for(const match of archiveMap.get(name).content.toString().matchAll(/url\(\s*['"]?([^'"\s)]+)['"]?\s*\)/g)){const specifier=match[1];if(/^(?:data:|https?:|#)/i.test(specifier))continue;const target=path.posix.normalize(path.posix.join(path.posix.dirname(name),specifier));assert.ok(!target.startsWith('../')&&archiveMap.has(target),'Stylesheet resource present: '+target);if(target.endsWith('.css'))cssQueue.push(target);}
  }
  const reachable=git(['rev-list','--objects','--all'],clone).split('\n').filter(line=>/\.(?:png|jpe?g|webp)$/i.test(line));
  const imageBlobs=reachable.map(line=>{const split=line.indexOf(' ');const id=line.slice(0,split),name=line.slice(split+1);return {id,path:name,bytes:Number(git(['cat-file','-s',id],clone))};});
  const tag='v3-validation-candidate-560afbf-local';
  git(['-c','user.name=V3 validation dry run','-c','user.email=v3-validation@example.invalid','tag','-a',tag,baseline,'-m','LOCAL SCRATCH ONLY: clean 560afbf candidate mechanics; not a product release'],clone);
  git(['switch','-c','dryrun-copy-v3',baseline],clone);
  git(['-c','user.name=V3 validation dry run','-c','user.email=v3-validation@example.invalid','merge','--no-ff','-s','ours',main,'-m','LOCAL SCRATCH ONLY: retain exact v3 tree while integrating main ancestry'],clone);
  const merge=git(['rev-parse','HEAD'],clone),parents=git(['show','-s','--format=%P','HEAD'],clone).split(' ');assert.deepEqual(parents,[baseline,main]);assert.equal(git(['rev-parse','HEAD^{tree}'],clone),tree);
  git(['switch','-c','dryrun-copy-main',main],clone);git(['merge','--ff-only','dryrun-copy-v3'],clone);
  assert.equal(git(['rev-parse','HEAD'],clone),merge);assert.equal(git(['rev-parse','HEAD^{tree}'],clone),tree);assert.equal(git(['diff','--exit-code',baseline,'HEAD'],clone),'');
  assert.equal(git(['rev-parse','refs/heads/main'],clone),main);assert.equal(git(['rev-parse','refs/heads/v3'],clone),baseline);assert.equal(git(['rev-parse',`${tag}^{commit}`],clone),baseline);
  const rootAfter={head:git(['rev-parse','HEAD']),refs:git(['show-ref']),main:git(['rev-parse','refs/heads/main'])};assert.deepEqual(rootAfter,rootBefore);
  const remoteAfter=git(['ls-remote','--heads','--tags',remote]);assert.equal(remoteAfter,remoteBefore,'Remote heads/tags unchanged during dry run');
  report={status:'passed',baseline,main,tree,environment:{node:process.version,platform:os.platform(),release:os.release(),git:git(['--version']),systemAutocrlf:git(['config','--system','--get','core.autocrlf']),archiveAutocrlf:false,cpu:os.cpus()[0]?.model},clone:{remote,full:true,shallow:false,alternates:false,initial,beforeSimulation},archive:{path:archiveFile,sha256:createHash('sha256').update(archiveBuffer).digest('hex'),bytes:archiveBuffer.length,entries:entries.length,files:files.length,directories:entries.length-files.length,uncompressedBytes:files.reduce((n,e)=>n+e.bytes,0),enumeration:entries.map(({content,...entry})=>entry),runtime:{entry:manifest.js,css:manifest.css,resources:['settings.html'],styleCount:styles.size,styles:[...styles].sort(),moduleCount:visited.size,modules:[...visited].sort(),dependencies,hostImports:[...hostImports].sort()},manifestVersion:manifest.version,secretScan:{suspiciousPaths:suspicious,scope:'Bounded filename and high-confidence credential-pattern scan; not a universal secret audit'}},historyImages:{count:imageBlobs.length,bytes:imageBlobs.reduce((n,f)=>n+f.bytes,0),entries:imageBlobs.sort((a,b)=>b.bytes-a.bytes)},simulation:{candidateTag:tag,candidateTarget:baseline,merge,parents,treeAfterMerge:tree,treeAfterFastForward:tree,copyMain:git(['rev-parse','refs/heads/dryrun-copy-main'],clone),originalCloneMain:git(['rev-parse','refs/heads/main'],clone),rootBefore,rootAfter,remoteRefsUnchanged:true,noPush:true,noHistoryRewrite:true},commands};
  await writeFile(path.join(artifact,'release-mechanics.json'),JSON.stringify(report,null,2));
  await writeFile(path.join(artifact,'archive-entries.txt'),entries.map(e=>`${e.name}\t${e.bytes}\t${e.compressed}`).join('\n')+'\n');
  console.log(JSON.stringify({status:report.status,cloneGitBytes:beforeSimulation.git.bytes,checkoutBytes:beforeSimulation.checkout.bytes,archiveBytes:report.archive.bytes,archiveFiles:files.length,runtimeModules:visited.size,merge,tree},null,2));
} catch(error){await writeFile(path.join(artifact,'failure.json'),JSON.stringify({error:error.message,commands},null,2));throw error;}
