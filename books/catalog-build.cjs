const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), file=path.join(__dirname,'index.html');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'catalog.json'),'utf8'));
const home=fs.readFileSync(path.join(root,'index.html'),'utf8');
const literary=fs.readFileSync(path.join(root,'bible-literary-map','index.html'),'utf8');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const homeFeatured=new Set(["fear-and-faith","waiting-and-time","transparent-lake"]);
const ids=new Set();for(const b of [...data.listed,...data.forthcoming]){assert(!ids.has(b.id),'duplicate '+b.id);ids.add(b.id);assert(b.title&&b.meta);if(b.purchase){assert(/^https:\/\/product\.kyobobook\.co\.kr\/detail\/S\d+$/.test(b.purchase));if(b.group==='성경문학지도'){assert(literary.includes(b.purchase),'literary introduction missing purchase: '+b.title);assert(!home.includes(b.purchase),'duplicate literary purchase on homepage: '+b.title);assert(home.includes('href="/bible-literary-map/"'),'homepage missing literary introduction link')}else{assert.equal(home.includes(b.purchase),homeFeatured.has(b.id),'homepage featured purchase mismatch: '+b.title)}}if(b.cover){assert(fs.existsSync(path.join(root,b.cover)),'missing cover '+b.cover)}}
assert(data.listed.every(b=>b.purchase&&b.cover));assert(data.forthcoming.every(b=>!b.purchase));
const action=b=>b.releaseDate?'교보문고에서 보기':'교보문고에서 구매하기';
const buy=b=>'<a class="bk-catalog__buy" href="'+esc(b.purchase)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(b.title)+' '+action(b)+'">'+action(b)+' ↗</a>';
const detail=(b,label='책 자세히 보기 →')=>'<a class="bk-link" href="'+esc(b.detail)+'" aria-label="'+esc(b.title)+' '+esc(label.replace(' →',''))+'">'+esc(label)+'</a>';
const index=`  <section class="bk-index" id="published-catalog" aria-labelledby="bk-index-title">
    <div class="bk-wrap">
      <div class="bk-index__head">
        <p class="bk-eyebrow">교보문고 등록 도서 · ${data.listed.length}권</p>
        <h1 class="bk-title" id="bk-index-title">말씀의 숲의 책</h1>
        <p class="bk-body">성경을 깊이 읽고, 삶을 성찰하는 책을 만납니다.</p>
      </div>
      <nav class="bk-catalog-nav" aria-label="도서 분야">${[...new Set(data.listed.map(b=>b.group))].map((g,i)=>`<a class="bk-link" href="#bk-catalog-group-${i}">${esc(g)}</a>`).join('')}<a class="bk-link" href="#bk-coming-title">제작 중인 책</a></nav>
      <div class="bk-catalog">${[...new Set(data.listed.map(b=>b.group))].map((g,i)=>`
        <section class="bk-catalog__group" aria-labelledby="bk-catalog-group-${i}">
          <div class="bk-catalog__group-head"><h2 id="bk-catalog-group-${i}">${esc(g)}</h2>${g==='성경문학지도'?'<a class="bk-link" href="/bible-literary-map/">실제 책 미리보기 →</a>':''}</div>
          <ul class="bk-catalog__list">${data.listed.filter(b=>b.group===g).map(b=>`
            <li class="bk-catalog__row" data-book-id="${esc(b.id)}"><img src="${esc(b.cover)}" alt="" width="74" height="105" loading="lazy" decoding="async"><div class="bk-catalog__info"><h3>${esc(b.title)}</h3><p>${esc(b.meta)}</p></div><div class="bk-catalog__actions">${b.detail?detail(b):''}${buy(b)}</div></li>`).join('')}
          </ul>
        </section>`).join('')}
      </div>
      <section class="bk-coming" aria-labelledby="bk-coming-title">
        <h2 id="bk-coming-title">제작 중인 책</h2>
        <ul>${data.forthcoming.map(b=>`<li data-book-id="${esc(b.id)}"><div><h3>${esc(b.title)}</h3><p>${esc(b.meta)}</p></div>${b.detail?detail(b,'미리보기 →'):''}</li>`).join('')}</ul>
      </section>
    </div>
  </section>`;
function replaceBlock(s,name,body){const start='<!-- CATALOG:'+name+':START -->',end='<!-- CATALOG:'+name+':END -->';assert(s.includes(start)&&s.includes(end));return s.replace(new RegExp(start+'[\\s\\S]*?'+end),start+'\n'+body+'\n  '+end)}
let before=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
let after=replaceBlock(before,'INDEX',index);
for(const b of [...data.listed,...data.forthcoming]){assert.equal(after.split('data-book-id="'+b.id+'"').length-1,1,'duplicate or missing catalog book: '+b.id);if(b.purchase)assert.equal(after.split(b.purchase).length-1,1,'duplicate or missing purchase: '+b.title)}
assert.equal((after.match(/class="bk-link" href="\/bible-literary-map\/">/g)||[]).length,1,'catalog preview link must appear once');
if(process.argv.includes('--check')){assert.equal(after,before,'catalog HTML out of date');console.log('PASS: '+data.listed.length+' registered, '+data.forthcoming.length+' forthcoming; source and HTML aligned; purchase links matched across homepage and literary introduction');}
else{fs.writeFileSync(file,after);console.log('Generated catalog HTML');}
