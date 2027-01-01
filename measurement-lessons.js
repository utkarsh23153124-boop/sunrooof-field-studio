// [diagram, English, Hindi]. Instructions never contain client data or guessed measurements.
export const lessons={
  slab:["room","Start at the finished floor. Measure straight up to the bottom of the concrete slab.","फर्श से सीधे ऊपर, पक्की छत तक नापें। यही कमरे की पूरी ऊँचाई है।"],
  ceiling:["room","Measure from the floor to the bottom of the false ceiling.","फर्श से सीधे ऊपर, फॉल्स सीलिंग के निचले हिस्से तक नापें।"],
  shed:["room","Start at the floor. Measure straight up to the bottom of the tin roof.","इसी जगह पर फर्श से सीधे ऊपर, टिन की छत तक नापें।"],
  choose:["room","Choose the surface above you. Then measure straight up from the floor to that surface.","पहले चुनें कि किस छत तक नापना है। फिर फर्श से उस छत तक सीधा नापें।"],
  across:["across","Measure inside the room, from the left wall straight across to the right wall.","कमरे के अंदर बाईं दीवार से दाईं दीवार तक सीधा नापें। यही चौड़ाई है।"],
  along:["along","Measure the inside length of the room, from the front wall to the back wall.","कमरे के अंदर सामने की दीवार से पीछे की दीवार तक सीधा नापें। यही लंबाई है।"],
  wall:["wall","Measure this wall from one inside corner to the next. Include any doors and windows along the way.","दीवार का एक अंदरूनी कोना पकड़ें। दूसरे कोने तक पूरा नापें। बीच में दरवाज़ा या खिड़की हो तो उसे भी गिनें।"],
  beam:["beam","Start at the concrete slab, next to the beam. Measure straight down to the bottom of the beam.","बीम के बगल में पक्की छत से शुरू करें। सीधे नीचे, बीम के निचले किनारे तक नापें।"],
  beamFloor:["beamFloor","Stand under the beam. Measure straight up from the floor to the bottom of the beam.","बीम के ठीक नीचे खड़े हों। फर्श से बीम के निचले किनारे तक सीधा नापें।"],
  beamWidth:["beamWidth","Measure the short side of the beam, from one edge to the other.","बीम की छोटी तरफ़ नापें। टेप एक किनारे से दूसरे किनारे तक रखें।"],
  pipeFloor:["pipeFloor","Start on the floor, right under the pipe. Measure straight up to the bottom of the pipe.","पाइप के ठीक नीचे फर्श से शुरू करें। सीधे ऊपर, पाइप के निचले किनारे तक नापें।"],
  pipeDrop:["pipeDrop","Measure down from the slab to the top edge of the pipe. Stop at the first edge. The app adds the outside diameter.","पक्की छत से नीचे नापें। पाइप का ऊपरी किनारा आते ही रुकें। ऐप बाहर का व्यास खुद जोड़ देगा।"],
  underBeam:["underBeam","Measure down from the underside of the beam to the top edge of the pipe. The app adds the outside diameter.","बीम के नीचे से पाइप के ऊपरी किनारे तक नापें। ऐप बाहर का व्यास खुद जोड़ देगा।"],
  pipeSunken:["pipeDrop","Measure down from the underside of the sunken slab to the top edge of the pipe. The app adds the outside diameter.","धँसी हुई स्लैब के नीचे से पाइप के ऊपरी किनारे तक नापें। ऐप बाहर का व्यास खुद जोड़ देगा।"],
  diameter:["diameter","Measure across the widest part of the pipe. Include the outer covering on both sides.","पाइप की सबसे चौड़ी जगह पर, एक बाहरी किनारे से दूसरे तक नापें। ऊपर की परत भी गिनें।"],
  wrap:["wrap","Wrap the tape once around the outside. Read the number where the tape meets the starting point. Enter that number.","बाहर से टेप एक बार लपेटें। जहाँ टेप शुरुआत के निशान से मिले, वही नाप भरें।"],
  ductFloor:["floor","Start right under the air duct. Measure straight up from the floor to the bottom of the duct.","एसी डक्ट के ठीक नीचे फर्श से शुरू करें। ऊपर डक्ट के निचले किनारे तक नापें।"],
  ductDrop:["drop","Start at the concrete slab. Measure straight down to the bottom of the air duct.","पक्की छत से सीधे नीचे, एसी डक्ट के निचले किनारे तक नापें।"],
  ductWidth:["beamWidth","Measure across the duct from one outer edge to the other. Include the covering.","डक्ट को एक बाहरी किनारे से दूसरे तक आड़ा नापें। ऊपर की परत भी गिनें।"],
  floor:["floor","Start on the floor directly below the item. Measure straight up to its lowest point.","ठीक नीचे फर्श से शुरू करें। सीधे ऊपर, इस चीज़ के सबसे निचले सिरे तक नापें।"],
  drop:["drop","Start at the concrete slab. Measure straight down to the lowest point of this item.","पक्की छत से इस चीज़ के सबसे निचले सिरे तक सीधा नापें।"],
  below:["below","Choose the beam. Start at the bottom of the beam. Measure down to the lowest point of this item.","पहले बीम चुनें। बीम के नीचे से इस चीज़ के सबसे निचले सिरे तक नापें।"],
  thickness:["thickness","Measure just the thickness, from the top surface to the bottom surface.","सिर्फ़ मोटाई नापें। ऊपर की सतह से नीचे की सतह तक टेप सीधा रखें।"],
  height:["height","Measure straight up from the bottom edge to the top edge.","नीचे के किनारे से ऊपर के किनारे तक सीधा नापें।"],
  top:["top","Measure straight up from the floor to the very top of this item.","फर्श से सीधे ऊपर, इस चीज़ के सबसे ऊपरी किनारे तक नापें।"],
  column:["width","Measure the front of the column from left to right. If all sides are equal, choose Square.","कॉलम की सामने वाली तरफ़ बाएँ से दाएँ नापें। चारों तरफ़ बराबर हों तो चौकोर चुनें।"],
  round:["diameter","Measure across the widest part of the circle, from one outer edge to the other.","गोल हिस्से की सबसे चौड़ी जगह नापें। टेप बीच से होकर दूसरे किनारे तक जाए।"],
  width:["width","Measure straight across from the left edge to the right edge.","बाएँ किनारे से दाएँ किनारे तक सीधा नापें।"],
  depth:["depth","Start at the front edge. Measure straight back to the rear edge.","अब दूसरी तरफ़ नापें। सामने वाले किनारे से पीछे वाले किनारे तक टेप सीधा रखें।"],
  length:["length","Measure the long side, from one end to the other.","लंबी तरफ़ का एक सिरा पकड़ें और दूसरे सिरे तक सीधा नापें।"],
  opening:["opening","Measure the clear space inside the frame, from left to right. Do not include the frame.","चौखट के अंदर बाएँ किनारे से दाएँ किनारे तक नापें। सिर्फ़ बीच की खाली जगह का नाप भरें।"],
  openHeight:["openHeight","Measure up from the bottom of the opening to the inside of the top frame.","चौखट के अंदर की ऊँचाई नापें। नीचे के किनारे से ऊपर के किनारे तक टेप सीधा रखें।"],
  sill:["sill","Measure from the floor up to the bottom of the window opening.","फर्श से वहाँ तक नापें जहाँ से खिड़की की खुली जगह शुरू होती है।"],
  gap:["gap","Measure straight from the wall to the nearest edge. If it touches the wall, enter zero.","दीवार से सबसे पास वाले किनारे तक सीधा नापें। दीवार से सटा हो तो शून्य भरें।"],
  spacing:["spacing","Measure the gap between the two nearest edges.","आमने-सामने के दोनों किनारों के बीच की खाली जगह नापें।"],
  offset:["offset","Start at the marked corner. Measure along the wall to the first edge you reach.","दिखाए गए कोने से शुरू करें। दीवार के साथ चलकर पहले किनारे तक नापें।"],
  diagonalAlong:["diagonalAlong","Find the point on the wall directly opposite this end of the pipe. Measure along the wall, from the marked corner to that point.","पाइप के इस सिरे के ठीक सामने दीवार पर निशान लगाएँ। बताए गए कोने से उस निशान तक दीवार के साथ नापें।"],
  diagonalAcross:["diagonalAcross","Start at the mark on the wall. Measure straight out to the same edge of the pipe.","दीवार पर लगे निशान से पाइप के उसी किनारे तक नापें। टेप दीवार से सीधा बाहर की ओर रखें।"],
  headOffset:["head","Start at the beam face or pipe edge you chose. Measure to the centre of the sprinkler head.","चुनी हुई बीम की सतह या पाइप के किनारे से स्प्रिंकलर के बीच तक सीधा नापें।"],
  headLevel:["headLevel","Measure straight up from the floor to the lowest point of the sprinkler head.","फर्श से सीधे ऊपर, स्प्रिंकलर के सबसे निचले सिरे तक नापें।"],
  productGap:["plan","Choose the gap you want from the frame to the wall or marked edge. Enter that distance.","दीवार या निशान से फ्रेम तक कितनी जगह छोड़नी है? यहाँ उतनी दूरी भरें।"],
  productSpacing:["productSpacing","Enter the gap you want between the two nearest edges. For two frames, choose which one to move.","दोनों किनारों के बीच कितनी जगह छोड़नी है? उतनी दूरी भरें। दो फ्रेम हों तो चुनें कि किसे खिसकाना है।"],
  diagonal:["diagonal","Use the same side of the pipe at both ends. Measure along the wall from the marked corner to that edge.","पाइप के दोनों सिरों पर एक ही तरफ़ का किनारा लें। बताए गए कोने से उस किनारे तक दीवार के साथ नापें।"],
  check:["check","Stretch the tape straight between the two marked corners. Enter that reading.","दोनों चुने हुए कोनों के बीच टेप सीधा तानें। जो नाप आए, वही भरें।"],
  route:["route","Measure only the straight section shown, up to the marked edge or end. The app draws the bend.","सिर्फ़ दिखाया गया सीधा हिस्सा नापें। जहाँ निशान है वहाँ तक टेप रखें। मोड़ अपने आप बन जाएगा।"],
  bend:["bend","Find where the pipe starts to bend. From there, measure straight to the corner shown.","जहाँ पाइप मुड़ना शुरू होता है, वहाँ से दिखाए गए कोने तक सीधा नापें।"],
  rise:["rise","Stretch a string between the two ends of the curve. Measure from the middle of the string to the curve.","दोनों सिरों के बीच धागा तानें। धागे के ठीक बीच से घुमाव तक की सीधी दूरी नापें।"],
  radius:["radius","Measure from the centre of the circle to the inside edge of the curve. If you only have the middle gap, choose that option.","गोले के बीच से घुमाव के अंदर वाले किनारे तक नापें। सिर्फ़ बीच की दूरी पता है तो वही विकल्प चुनें।"],
  outlet:["outlet","Start at the side of the duct. Measure out to the far edge of the vent.","जाली डक्ट से कितनी बाहर निकली है? डक्ट की साइड से जाली के बाहरी किनारे तक नापें।"],
  outletDrop:["outletDrop","Start at the bottom of the duct. Measure down to the bottom of the vent.","डक्ट के नीचे से जाली के निचले किनारे तक नापें। सिर्फ़ उतना भरें जितना जाली नीचे निकली है।"],
  head:["head","Measure straight out from the wall to the centre of the sprinkler head.","दीवार से स्प्रिंकलर के ठीक बीच तक सीधा नापें।"],
  centres:["centres","Measure from the centre of one sprinkler head to the centre of the next.","एक स्प्रिंकलर के बीच से अगले स्प्रिंकलर के बीच तक नापें।"],
  finished:["room","How much space do you need below the installed panels? Enter the minimum height from the floor.","पैनल लगने के बाद फर्श से उनके नीचे तक कम से कम कितनी ऊँचाई चाहिए? वही भरें।"],
  plan:["plan","Choose Automatic for the whole room. Choose By size for a specific design. Choose Marked for one area. Tap a gap to change it.","पूरे कमरे के लिए अपने आप चुनें। एक हिस्से के लिए एरिया बनाएँ। तय साइज़ चाहिए तो साइज़ चुनें। दूरी बदलने के लिए उस पर टैप करें।"],
  finish:["checklist","Tap each item marked for review. Check the measurements against the site. Then confirm the room.","सूची में एक-एक नाप पर टैप करके जाँचें। जहाँ ज़रूरत हो, ठीक करें। सभी नाप सही हों तो कमरा पक्का करें।"],
  cad:["file","Check the pending measurements first. Choose CAD to edit the drawing. Choose PDF to share it.","पहले बाकी नाप जाँच लें। ड्रॉइंग में बदलाव के लिए कैड लें। किसी को भेजने के लिए पीडीएफ लें।"],
  quote:["file","Choose the rooms for this client. Check each design and price. Preview the quote before you share it.","इस ग्राहक के कमरे चुनें। हर कमरे का डिज़ाइन और कीमत जाँचें। भेजने से पहले कोटेशन खोलकर देख लें।"],
  start:["plan","For a rectangle, enter the inside length and width. For other shapes, draw the walls. Tap each wall to enter its length.","कमरा आयताकार है तो अंदर की लंबाई और चौड़ाई भरें। आकार अलग है तो दीवारें बनाएँ। हर दीवार पर टैप करके उसका नाप भरें।"],
  angle:["angle","Start from the direction shown. Enter the angle of the turn in degrees.","दिखाई गई दिशा से कितना मोड़ है? यहाँ उसका कोण डिग्री में भरें।"],
  reading:["measure","Measure between the two points shown. Enter the reading in the unit next to the box.","दिखाए गए दोनों बिंदुओं के बीच नापें। बॉक्स के पास जो इकाई लिखी है, उसी में नाप भरें।"],
};

// Short captions for small screens. The expanded picture and audio use the full lesson.
export const captions={
  slab:["Floor to concrete slab","फर्श से पक्की छत तक"],
  ceiling:["Floor to false ceiling","फर्श से फॉल्स सीलिंग तक"],
  shed:["Floor to underside of roof","फर्श से टिन की छत तक"],
  choose:["Choose the ceiling first.","पहले छत की किस्म चुनें।"],
  across:["Inside width, left to right","अंदर बाएँ से दाएँ तक"],
  along:["Inside length, front to back","अंदर आगे से पीछे तक"],
  wall:["Corner to corner, including openings","कोने से कोने तक पूरा नापें।"],
  beam:["Slab to bottom of beam","छत से बीम के नीचे तक"],
  beamFloor:["Floor to bottom of beam","फर्श से बीम के नीचे तक"],
  beamWidth:["Measure the short side.","बीम की छोटी तरफ़ नापें।"],
  pipeFloor:["Floor to bottom of pipe","फर्श से पाइप के नीचे तक"],
  pipeDrop:["Slab to top of pipe","छत से पाइप के ऊपरी किनारे तक"],
  underBeam:["Beam underside to top of pipe","बीम के नीचे से पाइप के ऊपरी किनारे तक"],
  pipeSunken:["Sunken slab to top of pipe","धँसी स्लैब से पाइप के ऊपरी किनारे तक"],
  diameter:["Across the pipe, outside to outside","पाइप की पूरी बाहरी चौड़ाई"],
  wrap:["Once around the outside","टेप एक बार पूरा लपेटें।"],
  ductFloor:["Floor to bottom of duct","फर्श से डक्ट के नीचे तक"],
  ductDrop:["Slab to bottom of duct","छत से डक्ट के नीचे तक"],
  ductWidth:["Include the outer cover.","कवर समेत चौड़ाई नापें।"],
  floor:["Floor to lowest edge","फर्श से निचले किनारे तक"],
  drop:["Slab to lowest edge","छत से निचले किनारे तक"],
  below:["Bottom of beam to lowest edge","बीम के नीचे से निचले सिरे तक"],
  thickness:["Top face to bottom face","ऊपर से नीचे तक की मोटाई"],
  height:["Bottom edge to top edge","नीचे से ऊपर तक नापें।"],
  top:["Floor to top edge","फर्श से ऊपरी किनारे तक"],
  column:["Across the front of the column","कॉलम की सामने की चौड़ाई"],
  round:["Across the widest part","सबसे चौड़ी जगह पर नापें।"],
  width:["Left edge to right edge","बाएँ से दाएँ नापें।"],
  depth:["Front edge to back edge","आगे से पीछे तक नापें।"],
  length:["End to end on the long side","लंबी तरफ़ का पूरा नाप"],
  opening:["Inside the frame, left to right","चौखट के अंदर की चौड़ाई"],
  openHeight:["Height inside the frame","चौखट के अंदर की ऊँचाई"],
  sill:["Floor to bottom of window","फर्श से खिड़की के नीचे तक"],
  gap:["Wall to nearest edge","दीवार से पास वाले किनारे तक"],
  spacing:["Gap between facing edges","दो किनारों के बीच की दूरी"],
  offset:["Corner to first edge along wall","कोने से पहले किनारे तक"],
  diagonalAlong:["Along the wall to the mark","दीवार पर कोने से निशान तक"],
  diagonalAcross:["Wall mark to pipe edge","निशान से पाइप के किनारे तक"],
  headOffset:["Beam or pipe to sprinkler centre","बीम या पाइप से स्प्रिंकलर के बीच तक"],
  headLevel:["Floor to bottom of sprinkler","फर्श से स्प्रिंकलर के नीचे तक"],
  productGap:["Gap to wall or marked edge","दीवार या निशान से दूरी"],
  productSpacing:["Gap between the frames","फ्रेम के बीच की दूरी"],
  diagonal:["Corner to pipe edge","कोने से पाइप के किनारे तक"],
  check:["Straight between corners","दो कोनों के बीच सीधा नापें।"],
  route:["Only the straight section","सिर्फ़ सीधा हिस्सा नापें।"],
  bend:["Start of bend to corner","मोड़ की शुरुआत से कोने तक"],
  rise:["Middle of string to curve","धागे के बीच से घुमाव तक"],
  radius:["Centre to inside of curve","बीच से अंदर के किनारे तक"],
  outlet:["Duct side to edge of vent","डक्ट की साइड से जाली तक"],
  outletDrop:["Extra drop below duct","डक्ट से जाली कितनी नीचे है?"],
  head:["Wall to sprinkler centre","दीवार से स्प्रिंकलर के बीच तक"],
  centres:["Centre to centre","एक के बीच से दूसरे के बीच तक"],
  finished:["Minimum clear height","कम से कम कितनी ऊँचाई चाहिए?"],
  angle:["Angle in degrees","कोण डिग्री में भरें।"],
  reading:["Between the marked points","दोनों निशानों के बीच नापें।"],
};

export function lessonFor({id='',label='',object='',ref='',shape='',surface='',name='',path=''}){
  const s=label.toLowerCase(),o=object.toLowerCase();
  const pipe=/pipe|conduit/.test(o+' '+s),beam=/beam|girder/.test(o),duct=/duct/.test(o);
  if(id==='slab')return ['slab','ceiling','shed'].includes(surface)?surface:'choose';
  if(id==='headLevel'&&/top of head/.test(s))return 'top';
  if(id==='headLevel'&&/cover plate/.test(s))return 'floor';
  if(id==='wrapLength')return 'wrap';
  if(id==='routeWidth'||id==='routeEndWidth'){
    if(duct)return shape==='round'?'round':'ductWidth';
    return /pipe|conduit/.test(o)?'diameter':'width';
  }
  if(id.endsWith('topDrop'))return 'spacing';
  if(/cutout height/.test(s))return 'height';
  if(/cutout/.test(o)&&/span|width/i.test(id))return 'width';
  if(id==='mm')return 'wall';
  if(id==='outletDepth')return /across/.test(s)?'ductWidth':'outlet';
  if(id==='gapMm'||id==='beamGap')return /object|between|edge to edge/.test(s)?'spacing':'gap';
  if(/^end\d/.test(id)&&path==='diagonal')return /across/.test(s)?'diagonalAcross':/along/.test(s)?'diagonalAlong':'diagonal';
  if(/minimum finished/.test(s))return 'finished';
  if(/centre to centre/.test(s))return 'centres';
  if(/edge to edge|between panels|gap between/.test(s))return 'spacing';
  const fixed={headOffset:'headOffset',headLevel:'headLevel',boxWidth:'across',boxLength:'along',checkMm:'check',deg:'angle',rotation:'angle',routeAngle:'angle',
    radius:'radius',rise:'rise',outletDrop:'outletDrop',headSpacing:'centres',wallProjection:'head',wallToHead:'head',
    routeDepth:'thickness',routeRadius:'radius',routeAlong:'offset',routeAcross:'gap',areaMm:'slab',heightArea:'slab',
    inkNumber:'route',pos:'offset',walkAlong:'offset',walkAcross:'gap',frontHeight:'top',passageWidth:'across',
    offsetX:'width',offsetY:'depth',edgeDiameter:'diameter',outletLength:'length',stairRise:'height'};
  if(Object.hasOwn(fixed,id))return fixed[id];
  if(/sill|bottom of window/.test(s))return 'sill';
  if(/opening height|clear height/.test(s))return 'openHeight';
  if(/floor to slab|floor to ceiling/.test(s))return 'slab';
  if(/floor to top/.test(s))return 'top';
  if(ref?.startsWith('sunken:')||/sunken slab to top/.test(s))return pipe?'pipeSunken':'drop';
  if(ref==='beam'||/bottom of beam to/.test(s))return pipe?'underBeam':'below';
  if(ref==='floor'||/floor to |above floor|underside above/.test(s))return pipe?'pipeFloor':duct?'ductFloor':beam||/bottom of beam/.test(s)?'beamFloor':'floor';
  if(ref==='slab'||/slab to |below slab|beam drop/.test(s)||/_drop$/.test(id))return pipe?'pipeDrop':duct?'ductDrop':beam||/beam drop/.test(s)?'beam':'drop';
  if(/opening width|clear width/.test(s)||/door|window/.test(o)&&/width|span/.test(s))return 'opening';
  if(/diameter|^ø/.test(s)||shape==='round'&&id==='newWidth')return pipe?'diameter':'round';
  if(/curve start/.test(s))return 'bend';
  if(/radius/.test(s))return 'radius';
  if(/thickness|top to bottom/.test(s))return 'thickness';
  if(/from left|from top|from wall|along wall|from corner/.test(s)||['x','y'].includes(name))return 'offset';
  if(/gap|away from|to wall|clearance/.test(s))return 'gap';
  if(/other side|depth/.test(s)||name==='h')return 'depth';
  if(/width/.test(s)||id==='newWidth'||name==='w')return beam?'beamWidth':duct?'ductWidth':/column/.test(o)?'column':'width';
  if(/length|span/.test(s))return 'length';
  if(/height/.test(s))return 'height';
  return 'reading';
}

// All coordinates are diagram space. No guide marks are added to the survey SVG.
export function diagram(type){
  const box=(x,y,w,h,c='#e2eae7')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>';
  const line=d=>'<path d="'+d+'"/>';
  const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
  const green='#a2dfbd',blue='#b4e0ec',slab=box(8,5,144,8),floor=box(8,83,144,6);
  const room=box(10,6,140,82)+box(15,11,130,72,'#fff');
  const pipeY=type==='underBeam'?60:47;
  const pipe=dot(80,pipeY,12,blue),beam=box(47,13,61,19,green),duct=box(53,33,54,26,blue);
  let ink='',axis=[28,48,132,48];
  const floorRef=/Floor$|^floor$/.test(type),below=type==='underBeam'||type==='below';
  if(['room','beam','beamFloor','pipeFloor','pipeDrop','underBeam','floor','drop','below','top','sill','outletDrop','thickness'].includes(type)){
    const y=type==='pipeDrop'||type==='underBeam'?pipeY-12:type==='room'?13:type.startsWith('beam')?32:type==='top'?33:type==='outletDrop'?68:59;
    const start=type==='room'||floorRef||['top','sill'].includes(type)?83:below?32:type==='outletDrop'?59:type==='thickness'?33:13;
    ink=slab+floor+(below||type.startsWith('beam')?beam:'')+
      (/pipe|underBeam/.test(type)?pipe:type==='sill'?box(61,23,38,36,blue):type==='room'||type.startsWith('beam')?'':duct)+
      (type==='outletDrop'?box(62,59,36,9,'#83c0ca'):'')+line('M80 '+start+'H133 M80 '+y+'H133');
    axis=[127,start,127,y];
  }else if(['across','along','check','plan'].includes(type)){
    ink=room;axis=type==='along'?[80,11,80,83]:type==='check'?[15,83,145,11]:[15,47,145,47];
    if(type==='plan'){ink+=box(40,24,80,45,'#fff1bd')+line('M80 24V69 M40 46H120');axis=[15,47,40,47];}
  }else if(type==='wall'){ink=box(18,39,124,10)+line('M18 67V18 M142 67V18');axis=[18,24,142,24];}
  else if(['diameter','wrap'].includes(type)){
    ink=dot(80,47,32,blue)+dot(80,47,25,'#fff');
    if(type==='wrap'){ink+='<circle cx="80" cy="47" r="35" stroke="#bc561a" stroke-width="4" stroke-dasharray="4 2"/>';axis=[80,12,132,12];}
    else axis=[48,47,112,47];
  }else if(type==='cutoutTop'){
    ink=slab+floor+box(32,13,96,70)+box(50,43,60,26,'#fff');
    axis=[80,13,80,43];
  }else if(['opening','openHeight'].includes(type)){
    ink=floor+box(31,10,98,8)+box(31,18,8,65)+box(121,18,8,65);
    axis=type==='opening'?[39,54,121,54]:[80,83,80,18];
  }else if(['gap','offset','head'].includes(type)){
    ink=box(10,9,8,76)+box(18,9,132,6)+(type==='head'?box(18,46,78,6)+dot(96,49,10,'#faacab'):box(91,31,45,39,green));
    axis=type==='offset'?[18,31,91,31]:[18,49,type==='head'?96:91,49];
  }else if(type==='diagonalAlong'||type==='diagonalAcross'){
    ink=room+line('M45 47L137 66L135 76L43 57Z M45 47V11H15 M45 18H52V11');
    axis=type==='diagonalAlong'?[15,11,45,11]:[45,11,45,47];
  }else if(type==='headLevel'){
    ink=slab+floor+box(50,13,10,28)+box(42,41,26,10,'#faacab')+line('M55 51H121');
    axis=[113,83,113,51];
  }else if(type==='productSpacing'){
    ink=box(9,20,45,56,'#fff1bd')+box(106,20,45,56,'#fff1bd')+line('M9 48H54 M106 48H151 M31 20V76 M129 20V76');
    axis=[54,48,106,48];
  }else if(type==='diagonal'){
    ink=room+line('M15 31L145 67L145 77L15 41Z');axis=[15,11,15,31];
  }else if(type==='centres'||type==='spacing'){
    ink=type==='centres'?dot(32,48,14,'#faacab')+dot(128,48,14,'#faacab'):box(8,21,43,54,green)+box(109,21,43,54,blue);
    axis=type==='centres'?[32,48,128,48]:[51,48,109,48];
  }else if(type==='outlet'){ink=box(20,9,64,76,blue)+box(84,32,46,30,green);axis=[84,47,130,47];}
  else if(type==='beamWidth'){ink=box(56,6,48,82,green);axis=[56,47,104,47];}
  else if(type==='route'||type==='bend'){
    ink=line('M12 70H95Q124 70 124 41V10H110V41Q110 56 95 56H12Z')+line('M12 70V81M110 40V81');
    axis=type==='route'?[12,79,110,79]:[95,70,124,70];
  }else if(type==='rise'||type==='radius'){
    ink=line('M20 78A60 60 0 0 1 140 78H20');axis=type==='rise'?[80,78,80,18]:[80,78,128,42];
  }else if(type==='angle'){ink=line('M140 77H25L124 19 M76 77 A51 51 0 0 0 69 51');axis=[25,77,124,19];}
  else if(type==='file'||type==='checklist'){
    ink=box(46,6,68,82,'white')+line('M55 24l5 5 8-11 M55 45l5 5 8-11 M55 66l5 5 8-11 M76 24H105 M76 45H105 M76 66H105');axis=null;
  }else if(type==='length'){ink=box(13,30,134,34,blue);axis=[13,47,147,47];}
  else{ink=box(28,17,104,60,green);if(type==='height'||type==='depth')axis=[80,77,80,17];}
  if(axis){
    const [x,y,u,v]=axis,a=Math.atan2(v-y,u-x)*180/Math.PI;
    ink+='<g stroke="#a03b09" stroke-width="2.8">'+line('M'+x+' '+y+'L'+u+' '+v)+
      '<path class="tape" stroke="#ffce70" stroke-dasharray="4 8" stroke-width="1.6" d="M'+x+' '+y+'L'+u+' '+v+'"/>'+
      dot(x,y,4,'white')+dot(u,v,3,'#a03b09')+'<path transform="translate('+u+' '+v+') rotate('+a+')" d="M-8 -5L0 0L-8 5"/></g>';
  }
  return '<svg aria-hidden="true" viewBox="0 0 160 94" fill="none" stroke="#345a56" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">'+ink+'</svg>';
}

// Wall points use the visible perimeter of the faceplate or hole as the datum.
// Both guide sizes use this exact drawing, including when a field is still empty.
export function pointLesson(id,side,vertical,round,ref){
  const [surface,surfaceHi]=({slab:['slab','पक्की छत'],ceiling:['false ceiling','फॉल्स सीलिंग'],shed:['tin shed','टिन शेड']})[ref]||['top','ऊपर'];
  const key=id==='kGap'?side:id==='kOffset'?vertical:id==='kHeight'?'height':round?'diameter':'width';
  const [topic,en,hi,x,y,u,v]={
    left:['offset','Measure from the left corner to the left edge.','बाएँ कोने से बाएँ किनारे तक नापें।',8,50,round?72:68,50],
    right:['offset','Measure from the right corner to the right edge.','दाएँ कोने से दाएँ किनारे तक नापें।',172,50,round?108:112,50],
    floor:['floor','Measure up from the floor to the bottom edge.','फ़र्श से निचले किनारे तक ऊपर नापें।',90,96,90,68],
    top:['spacing','Measure down from the '+surface+' to the top edge.',surfaceHi+' से ऊपरी किनारे तक नीचे नापें।',90,4,90,32],
    width:['width',...lessons.width.slice(1),68,50,112,50],
    height:['height',...lessons.height.slice(1),90,68,90,32],
    diameter:['diameter','Measure across the widest part, edge to edge.','सबसे चौड़ी जगह पर एक किनारे से दूसरे तक नापें।',72,50,108,50]
  }[key];
  const a=Math.atan2(v-y,u-x)*180/Math.PI;
  const graphic=`<svg viewBox="0 0 180 100" data-direction="${key}" aria-hidden="true" fill="none" stroke="#45645d" stroke-width="2">
    <rect x="8" y="4" width="164" height="92" fill="white"/>
    <path d="M8 96H172" stroke-width="4"/>
    <g fill="#b2e8d3">${round?'<circle cx="90" cy="50" r="18"/>':'<rect x="68" y="32" width="44" height="36" rx="3"/>'}</g>
    <g stroke="#b4460a" stroke-linecap="round" stroke-width="3">
    <line x1="${x}" y1="${y}" x2="${u}" y2="${v}"/>
    <circle cx="${x}" cy="${y}" r="3" fill="white"/>
    <path transform="translate(${u} ${v}) rotate(${a})" d="M-8 -5L0 0L-8 5"/></g></svg>`;
  return {topic,en,hi,graphic,key:[key,round,ref].join('/')};
}

// Plan measurements start at the selected wall, not at a corner or at floor level.
export function planeLesson(id,data){
  const {first,second,angleA,angleB,wind}=data,round=data.round==='true';
  const a=Number(angleA)*Math.PI/180;
  const u=[Math.cos(a),Math.sin(a)],v=[-u[1],u[0]];
  const at=(x,y)=>[90+u[0]*x+v[0]*y,50+u[1]*x+v[1]*y];
  const gap=id==='kGap'||id==='kOffset',index=id==='kGap'?first:second;
  const wall='W'+(Number(index)+1),topic=gap?'gap':id==='kHeight'?'depth':round?'diameter':'width';
  let [,en,hi]=lessons[topic];
  const box=round?'<circle cx="90" cy="50" r="12"/>':
    '<polygon points="'+[at(-14,-10),at(14,-10),at(14,10),at(-14,10)].join(' ')+'"/>';
  let start,end,edge='';
  if(gap){
    const b=Number(id==='kGap'?angleA:angleB)*Math.PI/180;
    const n=[-Math.sin(b)*Number(wind),Math.cos(b)*Number(wind)];
    const sign=axis=>{const k=n[0]*axis[0]+n[1]*axis[1];return Math.abs(k)<1e-8?0:Math.sign(k);};
    end=round?[90-12*n[0],50-12*n[1]]:at(-14*sign(u),-10*sign(v));
    start=[end[0]-21*n[0],end[1]-21*n[1]];
    const tip=t=>[start[0]+n[1]*t,start[1]-n[0]*t];
    edge='<path d="M'+tip(-23)+'L'+tip(23)+'" stroke-width="4"/>';
    if(Number(index)>=0){
      en='Measure straight from '+wall+' to the nearest edge.';
      hi=wall+' से सबसे पास वाले किनारे तक सीधा नापें।';
    }
  }else if(round){start=at(-12,0);end=at(12,0);}
  else if(id==='kHeight'){start=at(0,-10);end=at(0,10);}
  else{start=at(-14,0);end=at(14,0);}
  if(!gap&&!round&&Number(first)>=0){
    const ref='W'+(Number(first)+1);
    en=topic==='depth'?'Measure the box from the edge facing '+ref+' to the opposite edge.':'Measure the width of the box along '+ref+'.';
    hi=topic==='depth'?ref+' की तरफ़ वाले किनारे से सामने वाले किनारे तक नापें।':ref+' के समानांतर बॉक्स की चौड़ाई नापें।';
  }
  const rot=Math.atan2(end[1]-start[1],end[0]-start[0])*180/Math.PI;
  const graphic='<svg viewBox="0 -14 180 128" data-direction="'+topic+'" aria-hidden="true" fill="none" stroke="#45645d" stroke-width="2">'+
    edge+'<g fill="#b2e8d3">'+box+'</g><g stroke="#b4460a" stroke-linecap="round" stroke-width="3">'+
    '<path d="M'+start+'L'+end+'"/><circle cx="'+start[0]+'" cy="'+start[1]+'" r="3" fill="white"/>'+
    '<path transform="translate('+end+') rotate('+rot+')" d="M-6 -4L0 0L-6 4"/></g></svg>';
  return {topic,en,hi,graphic,key:[data.surface,id,first,second,round].join('/')};
}
