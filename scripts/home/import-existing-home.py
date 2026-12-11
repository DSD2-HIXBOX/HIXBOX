"""Import the user's approved original lobby build; preserve artwork and model bytes."""
from pathlib import Path
import zipfile, unicodedata, re, gzip, hashlib, json
archive=next(p for p in Path('/Users/jinseulgi/Downloads').glob('*.zip') if unicodedata.normalize('NFC',p.name)=='통합플랫폼.zip')
target=Path('public/home');target.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(archive) as z:
    top=z.namelist()[0].split('/')[0]+'/dist/'
    for info in z.infolist():
        if not info.filename.startswith(top) or info.is_dir():continue
        name=info.filename[len(top):]
        try:name=name.encode('cp437').decode('utf8')
        except (UnicodeError,ValueError):pass
        if any(part.startswith('.') or part=='..' for part in Path(name).parts):continue
        data=z.read(info)
        if name.endswith('.glb'):
            packed=gzip.compress(data,compresslevel=6,mtime=0);folder=target/'model';folder.mkdir(exist_ok=True);parts=[]
            for offset in range(0,len(packed),20_000_000):
                chunk=packed[offset:offset+20_000_000];file=f'part-{len(parts)+1}.bin';(folder/file).write_bytes(chunk);parts.append({'file':file,'bytes':len(chunk)})
            (folder/'manifest.json').write_text(json.dumps({'originalFile':name,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'encoding':'gzip','parts':parts},indent=2)+'\n');continue
        if name.endswith('.html'):
            text=data.decode().replace('src="/assets/','src="./assets/').replace('href="/assets/','href="./assets/')
            text=text.replace('</body>','<script type="module" src="./navigation.js"></script>\n</body>');data=text.encode()
        elif name.endswith('.js'):
            text=data.decode()
            if 'school-DULmEnFt.glb' in text:
                text='import {restoreHomeModel} from "../restore-model.js";\n'+text.replace('"/assets/school-DULmEnFt.glb"','await restoreHomeModel()')
            text=re.sub(r'"/assets/([^"\n]+)"',lambda m:'new URL("./'+m[1]+'",import.meta.url).href',text);data=text.encode()
        elif name.endswith('.css'):
            data=data.decode().replace('/assets/','./').replace('/fonts/','../fonts/').encode()
        dest=target/name;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
print('Imported original RE:ACT lobby to /home/index.html; original GLB preserved in lossless parts.')
