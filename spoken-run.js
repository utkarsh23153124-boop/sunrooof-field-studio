// Dictation proposes one straight wall-to-wall run. The survey editor owns
// geometry, pending checks, undo and the final Save action.
import {parseLength,pipeKinds,toBottomMm} from './model.js';
import {screenAngle} from './plan-view.js';

const aliases=[
  [/व्यास|डायमीटर|डायामीटर/g,'diameter'],
  [/मिमी|मिलीमीटरों|मिलीमीटर|मिली मीटर|एमएम|millimet(?:er|re)s?/g,'mm'],
  [/सेंटीमीटर|सेंटी मीटर|centimet(?:er|re)s?/g,'cm'],
  [/मीटर|(^|[^a-z])met(?:er|re)s?\b/g,'$1 m'],[/इंच|inches|inch/g,'in'],[/फीट|फ़ीट|फुट|feet|foot/g,'ft'],
  [/दाईं|दायीं|दाहिनी|दाएं|दाएँ|राइट|dayi/g,'right'],[/बाईं|बायीं|बाएं|बाएँ|बाई|लेफ्ट|bayi/g,'left'],
  [/ऊपर(?: की)?|ऊपरी|टॉप|upar/g,'top'],[/नीचे(?: की)?|बॉटम|niche|neeche/g,'bottom'],
  [/दीवार|वाल|deewar|diwar/g,'wall'],[/बीम/g,'beam'],[/पाइप/g,'pipe'],[/फायर|फ़ायर/g,'fire'],
  [/एसी|ए सी/g,'ac'],[/डक्ट/g,'duct'],[/चौड़ाई|चौड़ाई|चौड़[ाी]|विड्थ|चौडाई|विथ|chodai|chaudai/g,'width'],
  [/ड्रॉप|ड्राप/g,'drop'],[/दूरी|गैप|doori|distance/g,'gap'],
  [/मोटाई|थिकनेस|\b(?:motaai|motai|thick|thickness)\b/g,'depth'],
  [/गोल|राउंड|राउण्ड/g,'round'],[/आयताकार/g,'rectangular'],
  [/लगाओ|लगाना|लगाएं|रखो|पर|की|का|और|को|है|वाली|एक/g,' ']
];
const types={'beam':'Beam','duct':'Duct','ac duct':'Duct','pipe':'Pipe','fire pipe':'FirePipe','ac pipe':'ACPipe'};
const directions=['right','bottom','left','top'];
const ductHint='Give the wall, gap and drop. For a rectangular duct, add width and top-to-bottom thickness. For a round duct, give the diameter.';
const ductHintHi='दीवार, दूरी और ड्रॉप बताएँ। आयताकार डक्ट के लिए चौड़ाई और ऊपर से नीचे तक की मोटाई लिखें। गोल डक्ट के लिए व्यास लिखें।';
export function parseRun(text,unit='mm'){
  let duct=false;
  const fail=()=>{throw Error(duct?ductHint:'Check the wall, gap, width and drop. Use numbers and units.');};
  if(typeof text!=='string'||text.length>300)fail();
  let s=text.normalize('NFC').toLowerCase().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406))
    .replace(/[।.]\s*$/,'');
  if(/[+@#~!-]/.test(s))fail();
  s=s.replace(/[′’']/g,' ft ').replace(/[″”"]/g,' in ');
  for(const [pattern,value] of aliases)s=s.replace(pattern,' '+value+' ');
  // Only accept a grouped integer when the unit is explicitly millimetres.
  // A comma can also mean a decimal point or separate two measurements.
  s=s.replace(/(?<![\d.,])([1-9]\d{0,2}(?:,\d{3})+)(?=\s*mm\b)/g,n=>n.replaceAll(',',''));
  if(/\d,\d/.test(s))throw Error('Remove the comma and write the unit, like 1500 mm or 1.5 m.');
  s=s.replace(/,/g,' # ');
  s=s.replace(/\b(?:add|place|please|a|the|at|of|away|and|with|is|side|lagao|par|pe|ki|ka|wali|ek|laga|do)\b/g,' ')
    .replace(/\s+/g,' ').trim();
  const shape=s.match(/\b(?:round|rectangular)\b/)?.[0];
  if(shape)s=s.replace(/\b(?:round|rectangular)\b/,'').replace(/\s+/g,' ').trim();
  const matches=[...s.matchAll(/\b(?:(?:ac|fire) )?(?:pipe|duct)\b|\bbeam\b/g)];
  if(matches.length!==1||!types[matches[0][0]])fail();
  const kind=types[matches[0][0]];
  duct=kind==='Duct';
  // A diameter explicitly defines a round section. Never infer thickness
  // from the slab drop, or interpret a width as a diameter.
  const round=duct&&/\bdiameter\b/.test(s);
  if(shape&&(!duct||shape!==(round?'round':'rectangular')))fail();
  const labels=duct&&!round?['width','depth','gap','drop']:['width','gap','drop'];
  s=s.replace(matches[0][0],' # ');
  const ref=s.match(/\b(?:w\s*|wall\s+)([1-9]\d?)\b|\b(left|right|top|bottom)\b(?:\s+wall\b)?/);
  if(!ref)fail();
  s=s.replace(ref[0],' ! ').replace(/\s+/g,' ').trim();
  const values=[];
  s=s.replace(/\d+(?:\.\d+)?\s*(?:ft\s*\d+(?:\.\d+)?\s*in|mm|cm|ft|in|m)?\b/g,v=>{
    values.push(parseLength(v,unit));return ' @ ';
  }).replace(/\s+/g,' ').trim();
  if(values.length!==labels.length)fail();
  // Keep “500 from W2” bound to the wall, even when the size comes
  // first. A comma, wall or object separates neighbouring readings.
  const tokens=s.replace(/@ from !/g,'~ !').replace(/\bfrom !/g,'!')
    .replace(/! (?:se|से) @/g,'! ~').replace(/(?:\bse\b|से) /g,'')
    .replace(/@ wide\b/g,'width @').split(' ');
  const solutions=[];
  function pair(i,n,fields){
    while(tokens[i]==='#'||tokens[i]==='!')i++;
    if(i===tokens.length){
      if(n===labels.length)solutions.push(fields);
      return;
    }
    const take=(label,number,count)=>{
      if(label==='diameter'&&(kind.endsWith('Pipe')||round))label='width';
      if(!labels.includes(label)||label in fields)return;
      if(number!=='@'&&!(number==='~'&&label==='gap'))return;
      pair(i+count,n+1,{...fields,[label]:values[n]});
    };
    // Both “width 300” and “300 width” are natural. Only the wall
    // distance may omit its label. Reject competing interpretations.
    take(tokens[i],tokens[i+1],2);
    take(tokens[i+1],tokens[i],2);
    take('gap',tokens[i],1);
  }
  pair(0,0,{});
  if(solutions.length>1)throw Error(duct?ductHint:'Give each number a name, like gap 500 mm, width 300 mm, drop 250 mm.');
  if(!solutions.length)fail();
  const [readings]=solutions;
  if(!(readings.gap>=0&&readings.width>0&&(pipeKinds.has(kind)?readings.drop>=0:readings.drop>0)))fail();
  if(duct){
    readings.section=round?'round':'rect';
    if(round)readings.depth=readings.width;
    if(!(readings.depth>0))fail();
  }
  return {kind,wall:ref[1]?Number(ref[1])-1:ref[2],...readings};
}

export function resolveRun(command,walls,pose,slab){
  const {kind,width,gap,wall,depth,section}=command;
  const drop=toBottomMm(kind,'slab',command.drop,width);
  const sign=Math.sign(walls.reduce((s,w)=>s+w.start.x*w.end.y-w.end.x*w.start.y,0));
  const last=walls.at(-1)?.end;
  if(!sign||Math.hypot(last.x-walls[0].start.x,last.y-walls[0].start.y)>1e-6)throw Error('Close the room first.');
  const candidates=walls.filter(w=>typeof wall==='number'?w.index===wall:
    Math.abs(screenAngle(w.angle-sign*90,pose)-directions.indexOf(wall)*90)<1e-6);
  if(candidates.length!==1||candidates[0].rise)throw Error('Give one straight wall number, such as W2.');
  if(slab&&drop>=slab)throw Error('Drop must be less than the room height.');
  if(kind==='Duct'&&(!['round','rect'].includes(section)||!(depth>0)||section==='round'&&depth!==width))throw Error(ductHint);
  const w=candidates[0];
  return {type:'feature',kind,wall:w.index,run:0,side:sign,gap,width,span:w.length,drop,fitWall:true,
    ...(kind==='Duct'?{section,depth}:{}),
    followFaces:true,clearanceMeasured:true,positionSource:'wall extent'};
}

export function installDictation($,unit,prepare){
  const dialog=$('speechSheet'),field=$('speechText'),record=$('recordSpeech'),status=$('speechMessage');
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  let session=null,hi;
  const t=(en,hindi)=>hi?hindi:en;
  function stop(){
    const previous=session;session=null;
    previous?.abort();
    record.textContent=t('Use mic','माइक चालू करें');
    $('previewSpeech').disabled=false;
    field.readOnly=false;
  }
  dialog.onclose=stop;
  $('stopSpeech').onclick=()=>dialog.close();
  $('speakPlan').onclick=()=>{
    hi=document.documentElement.lang==='hi';
    stop();field.value='';status.textContent='';
    $('speechTitle').textContent=t('Speak or type','बोलें या लिखें');
    $('stopSpeech').textContent=t('Cancel','रद्द करें');
    $('speechHint').textContent=t('Give the wall, gap and size. For pipes, say the outside diameter and the drop from slab to pipe top. For beams and ducts, measure to the bottom. Include duct thickness.',
      'दीवार, दूरी और नाप बोलें। पाइप के लिए बाहर का व्यास और स्लैब से पाइप के ऊपरी किनारे तक का ड्रॉप बोलें। बीम और डक्ट के लिए नीचे तक नापें। डक्ट की मोटाई भी बताएँ।');
    $('speechSample').textContent=t('Beam, right wall, gap 500 mm, width 300 mm, drop 250 mm',
      'बीम, दाईं दीवार, दूरी 500 मिमी, चौड़ाई 300 मिमी, ड्रॉप 250 मिमी');
    field.setAttribute('aria-label',t('Measurement','नाप'));
    field.placeholder=t('Use a wall number like W2. Unit is ','दीवार का नंबर जैसे W2 भी बोल सकते हैं। इकाई ')+unit();
    $('previewSpeech').textContent=t('Preview','ड्रॉइंग देखें');
    record.hidden=!Recognition;
    $('speechPrivacy').textContent=Recognition?t('Your browser may send audio to its speech service. Type for offline use.',
      'ब्राउज़र आवाज़ अपनी सेवा को भेज सकता है। ऑफलाइन इस्तेमाल के लिए टाइप करें।'):
      t('Use your keyboard mic or type here.','कीबोर्ड के माइक से बोलें या यहाँ लिखें।');
    dialog.showModal();
  };
  const fallback=()=>t('Could not hear you. Try again or use the keyboard mic.','आवाज़ नहीं मिली। दोबारा बोलें या कीबोर्ड का माइक इस्तेमाल करें।');
  record.onclick=()=>{
    if(session){stop();status.textContent='';return;}
    try{
      const recognition=session=new Recognition();
      recognition.lang=hi?'hi-IN':'en-IN';recognition.continuous=false;recognition.interimResults=false;
      field.readOnly=true;$('previewSpeech').disabled=true;
      record.textContent=t('Stop','रोकें');status.textContent=t('Listening…','सुन रहे हैं…');
      recognition.onresult=e=>{
        if(session!==recognition||!dialog.open)return;
        field.value=e.results[0][0].transcript;
        status.textContent=t('Check the numbers before previewing.','ड्रॉइंग देखने से पहले नाप जाँच लें।');
        stop();
      };
      recognition.onerror=recognition.onend=()=>{
        if(session!==recognition)return;
        stop();status.textContent=fallback();
      };
      recognition.start();
    }catch{stop();status.textContent=fallback();}
  };
  $('speechForm').onsubmit=e=>{
    e.preventDefault();if(session)return;
    let preview;
    try{preview=prepare(field.value);}
    catch(err){
      if(err.message===ductHint||err.message.startsWith('The vertical depth exceeds')){
        status.textContent=err.message===ductHint?t(ductHint,ductHintHi):
          t('The duct thickness or diameter exceeds the slab drop. Check both readings.',
            'डक्ट की मोटाई या व्यास दर्ज किए गए ड्रॉप से ज़्यादा है। दोनों नाप जाँचें।');
        field.focus();
        return;
      }
      status.textContent=hi?(err.message.startsWith('Remove the comma')?'कॉमा हटाकर इकाई लिखें, जैसे 1500 mm या 1.5 m।':err.message.startsWith('Give each')?'हर नाप का नाम पहले बोलें। जैसे दूरी 500 मिमी, चौड़ाई 300 मिमी, ड्रॉप 250 मिमी।':err.message.includes('wall number')?'दीवार का नंबर बोलें, जैसे W2।':'दीवार, दूरी, चौड़ाई और ड्रॉप जाँचें। नाप अंकों में दें।'):err.message;
      return;
    }
    dialog.close();preview();
  };
}
