// Deterministic form adapter. Never uses vacancy text as instructions and never
// fabricates answers. A submission without positive confirmation is uncertain.
export async function applyInPage(page,task,{resumePath,report,allowLocal=false}) {
 const {job,candidate,application}=task;let sent=false;
 const allowed=new Set([new URL(job.url).hostname,new URL(job.applyUrl).hostname]);
 const localHosts=['localhost','127.0.0.1','[::1]'];
 if(!allowLocal && [...allowed].some(h=>localHosts.includes(h)||/^\d+\./.test(h)))throw new Error('Недозволена адреса форми');
 try {
  await page.goto(job.applyUrl,{waitUntil:'domcontentloaded',timeout:20000});
  if(!allowed.has(new URL(page.url()).hostname))throw new Error('Форма перенаправила на інший домен; потрібна перевірка');
  const text=await page.locator('body').innerText();
  if(/no longer available|position (?:has been )?filled|job (?:has been )?closed/i.test(text)){await report('cancelled','Роботодавець закрив вакансію');return;}
  // Ensure we are applying to the intended job, not a generic talent pool.
  const words=job.title.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
  if(words.filter(w=>w.length>2).some(w=>!text.toLowerCase().includes(w)))throw new Error('Назва вакансії не підтверджена на формі');
  if(!(await page.locator('input[type=file]').count())) {
   const apply=page.getByRole('link',{name:/^(apply|apply now|apply for this job|відгукнутися|подати заявку)$/i}).first();
   if(await apply.count()){const href=await apply.getAttribute('href');if(href){const u=new URL(href,page.url());if(!allowed.has(u.hostname))throw new Error('Форма на іншому домені; потрібна перевірка');await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:15000});}}
   else {const button=page.getByRole('button',{name:/^(apply|apply now|apply for this job)$/i}).first();if(await button.count())await button.click();}
  }
  if(await page.locator('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], .g-recaptcha, .h-captcha, .cf-turnstile').count())throw new Error('CAPTCHA: потрібна ручна подача за посиланням');
  const file=page.locator('input[type=file]').first();if(!(await file.count()))throw new Error('Не знайдено підтримуваної форми з резюме');
  const form=file.locator('xpath=ancestor::form').first();if(!(await form.count()))throw new Error('Форма нестандартна; потрібен окремий адаптер');
  const action=await form.getAttribute('action');if(action){const u=new URL(action,page.url());if(!allowed.has(u.hostname))throw new Error('Отримувач форми потребує перевірки');}
  const fields=await form.locator('input,textarea,select').evaluateAll(elements=>elements.map((el,i)=>({index:i,type:el.type||el.tagName.toLowerCase(),name:el.name||'',label:[...(el.labels||[])].map(l=>l.innerText).join(' ')||el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.name||`Field ${i}`,required:el.required||el.getAttribute('aria-required')==='true',visible:!!(el.offsetWidth||el.offsetHeight||el.getClientRects().length),disabled:el.disabled,hasValue:!!el.value})));
  const missing=[];
  const nameParts=candidate.name.trim().split(/\s+/);
  for(const f of fields){
   if(f.disabled||['hidden','submit','button','file'].includes(f.type)||!f.visible)continue;
   const label=f.label.replace(/\s+/g,' ').trim().slice(0,300),key=label.toLowerCase();
   let value=application.answers[label];
   if(value===undefined){
    if(/first.?name|given.?name/.test(key))value=nameParts[0];
    else if(/last.?name|family.?name|surname/.test(key))value=nameParts.slice(1).join(' ');
    else if(/^(full name|name|your name|ім.?я)[ *:]*$/.test(key))value=candidate.name;
    else if(/e.?mail/.test(key))value=candidate.email;
    else if(/phone|mobile number|телефон/.test(key))value=candidate.phone;
    else if(/linkedin/.test(key))value=candidate.linkedin;
    else if(/github/.test(key))value=candidate.github;
    else if(/^(current location|location|city)[ *:]*$/.test(key))value=candidate.location;
   }
   const input=form.locator('input,textarea,select').nth(f.index);
   if(value){
    if(f.type==='checkbox'){if(value==='true')await input.check();else if(value==='false')await input.uncheck();else missing.push(label);}
    else if(f.type==='radio'){missing.push(label);}
    else if(f.type==='select-one'){try{await input.selectOption({label:value});}catch{missing.push(label);}}
    else await input.fill(value);
   }else if(f.required)missing.push(label);
  }
  const uploadCount=await form.locator('input[type=file]').count();
  if(uploadCount>1)throw new Error('Форма має кілька вкладень; потрібна перевірка');
  if(missing.length){await report('needs_input','Заповни обов’язкові відповіді',missing);return;}
  if(!application.dispatch){await report('ready','Поля перевірено. Готово до подачі з поточним CV.');return;}
  // Upload is deferred until an actual dispatch, because some sites immediately
  // transfer files on selection rather than waiting for the submit button.
  await file.setInputFiles(resumePath);
  const valid=await form.evaluate(f=>f.checkValidity());
  if(!valid){await report('needs_input','Форма не пройшла перевірку обов’язкових полів');return;}
  const submit=form.getByRole('button',{name:/submit application|send application|apply|надіслати|відправити|подати/i});
  if(await submit.count()!==1)throw new Error('Не вдалося однозначно визначити кнопку подачі');
  // Persist before the external side effect: crashes can never trigger a retry.
  await report('submitting','Відправлення форми');sent=true;
  await submit.click();
  const confirmation=/application (?:has been |was )?(?:successfully )?(?:submitted|received)|thank you for applying|thanks for applying|заявку (?:успішно )?(?:надіслано|отримано)/i;
  try {await page.getByText(confirmation).first().waitFor({timeout:10000});const proof=(await page.getByText(confirmation).first().innerText()).slice(0,500);await report('submitted','Сайт підтвердив отримання заявки',[],proof);}
  catch{await report('uncertain','Немає однозначного підтвердження. Автоматичного повтору не буде.');}
 }catch(e){await report(sent?'uncertain':'needs_input',e.message||String(e));}
}
