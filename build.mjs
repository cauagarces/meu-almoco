import fs from 'node:fs'
const types={js:'text/javascript;charset=utf-8',html:'text/html;charset=utf-8',png:'image/png',webmanifest:'application/manifest+json'}
let files={}
for(const f of ['qr.png','index.html','app.js','reminders.js','sw.js','app.webmanifest','almoco192.png','almoco512.png','maskable.png']){
 files['/'+f]=[types[f.split('.').pop()],fs.readFileSync('client/'+f).toString('base64')]
}
fs.appendFileSync('dist/server/index.js','\nconst files='+JSON.stringify(files)+'\n')
