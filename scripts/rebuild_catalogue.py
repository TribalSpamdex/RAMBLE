#!/usr/bin/env python3
"""Rebuild the pinned walking catalogue into a staging directory, optionally install it."""
import argparse,hashlib,json,pathlib,shutil,subprocess,sys,tempfile,urllib.request
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--source-dir',type=pathlib.Path,required=True,help='Cache of the three downloaded source snapshots')
parser.add_argument('--output-dir',type=pathlib.Path,required=True,help='Staging directory; unrelated application files are not removed')
parser.add_argument('--download',action='store_true',help='Download missing snapshots and verify their pinned checksums')
parser.add_argument('--install',action='store_true',help='Copy built catalogue/geometry files into public/data and audits into data-audit')
args=parser.parse_args();app=pathlib.Path(__file__).resolve().parents[1];source=args.source_dir.resolve();out=args.output_dir.resolve()
if source==out:parser.error('Choose separate source and output directories.')
source.mkdir(parents=True,exist_ok=True);out.mkdir(parents=True,exist_ok=True)
manifest=json.loads((app/'data-audit/source-manifest.json').read_text())
for entry in manifest['sources']:
 target=source/entry['file']
 if not target.exists():
  if not args.download:raise SystemExit('Missing source '+str(target)+'. Supply the pinned snapshot or use --download.')
  request=urllib.request.Request(entry['url'],headers={'User-Agent':'AmbleUK-catalogue-builder/1.0 (source snapshot import)'})
  with urllib.request.urlopen(request,timeout=45) as response, tempfile.NamedTemporaryFile(dir=source,delete=False) as temp:
   temp_path=pathlib.Path(temp.name);shutil.copyfileobj(response,temp)
  if hashlib.sha256(temp_path.read_bytes()).hexdigest()!=entry['sha256']:
   temp_path.unlink();raise SystemExit('Source changed: '+entry['file']+'. Review the new snapshot; checksum verification was not bypassed.')
  temp_path.replace(target)
 if hashlib.sha256(target.read_bytes()).hexdigest()!=entry['sha256']:raise SystemExit('Checksum mismatch: '+str(target))
steps=[('enrich_catalogue.py',['--source-dir',str(source),'--output-dir',str(out),'--app-root',str(app)]),('finalize_catalogue.py',['--source-dir',str(source),'--output-dir',str(out)]),('publisher_starts.py',['--output-dir',str(out)]),('deduplicate_catalogue.py',['--output-dir',str(out)])]
for name,arguments in steps:subprocess.run([sys.executable,str(app/'scripts'/name),*arguments],check=True,cwd=app)
if args.install:
 for file in (out/'data').glob('*.json'):shutil.copy2(file,app/'public/data'/file.name)
 for name in ('dedup-audit.json','forestry-audit.json','geocoding-audit.json','publisher-starts.json','canonical-alias-audit.json','catalogue-counts.json'):shutil.copy2(out/name,app/'data-audit'/name)
 print('Installed rebuilt catalogue and audits. Run node tests/catalogue.cjs before publishing.')
else:print('Built staging catalogue at '+str(out/'data/catalogue.json'))
