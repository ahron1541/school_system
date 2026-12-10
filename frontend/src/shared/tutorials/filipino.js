// Order matches the existing safe tour targets; translations never introduce actions.
export const filipinoTours={
 students:['Hanapin ang estudyante',[
 ['Maghanap','Ilagay ang pangalan o student number. Hintayin ang tugmang resulta.'],
 ['Paliitin ang resulta','Pumili ng academic o status filter. Nananatiling nakikita ang active chips kahit sarado ang More filters.'],
 ['Ayusin ang listahan','Piliin ang Student heading para sa surname sorting; piliin muli para baligtarin ang ayos.'],
 ['Bilang ng rows','Pumili ng 10, 20 o 50 rows. Nananatili ang search at filters.'],
 ['Suriin ang resulta','Buksan ang tamang estudyante gamit ang view action. Walang awtomatikong pinipili ang gabay. Kung walang resulta, ayusin ang filters.']]],
 registration:['Magdagdag o mag-edit ng estudyante',[
 ['Buksan ang form','Piliin ang Add student upang makita ang form. Hindi pa ito nagsa-save ng rekord.'],
 ['Suriin ang detalye','Sagutan lamang para sa awtorisadong registration. May mga hakbang para sa profile, academic at karagdagang detalye.'],
 ['Review bago save','Sinusuri ng Continue ang required fields. Ang Create student o Save changes ay nagsusulat ng tunay na rekord. Hindi kailangang magsumite para matapos ang gabay.']]],
 rfid:['RFID assignment',[
 ['Piliin ang tamang estudyante','Buksan ang profile at Edit student para sa RFID section. Hindi pipili ang gabay para sa iyo.'],
 ['RFID ng bagong estudyante','Nasa Additional information ang capture sa bagong registration. Simulan lamang kung talagang magbabasa ng card.'],
 ['Hindi validation ang capture','Suriin ang UID at i-save sa form. Hindi awtomatikong semester-validated ang card. Hindi maaaring gamitin ang card na naka-assign sa iba.']]],
 validation:['Student ID validation',[
 ['Selected IDs','I-scan ang isa o higit pang IDs. Ihinto ang scanning, suriin ang listahan at kumpirmahin ang validation. Hindi sapat ang scan lang.'],
 ['Simulan o ihinto','May tunay na capture request ang Start scanning. Pinapanatili ng Stop scanning ang listahan. Hindi ito awtomatikong ginagawa ng gabay.'],
 ['Status ng scanner','Hindi patunay ng readiness ang Waiting for Admin Scanner. Capture lang ang Card received, hindi validation.'],
 ['Suriin ang mga estudyante','Suriin ang pangalan, numero at status. Piliin ang eligible students; alisin ang maling row. Normal ang empty table bago mag-scan.'],
 ['Kumpirmahin','Nagsa-save ang Validate selected IDs matapos kumpirmahin. Sa unconfirmed result, gamitin ang Retry submission. Hindi nagsusumite ang gabay.'],
 ['Discard at pagsara ng gabay','Tinatanggal ng Cancel and remove ang pending selections matapos kumpirmahin. Row trash button para sa isang ID. Gabay lang ang isinasara ng Cancel tutorial.']]],
 semester:['Kasalukuyang semester',[
 ['Suriin ang semester','Magkaiba ang enrollment at ID validation. Walang ID validation sa Midyear.'],
 ['Tunay na pagbabago','May epekto sa operasyon ang pag-create at pag-activate ng semester. Hindi kailangan ng pagbabago para matapos ang paliwanag.']]],
 overview:['Unawain ang Overview',[
 ['Entry totals','Accepted records ang Entry scans; distinct students ang Unique students. Hindi ito campus occupancy.'],
 ['Administrative totals','Current cases sa lahat ng petsa ang pending reports. Suriin ang semester rules para sa unvalidated IDs.'],
 ['Reporting period','Pumili ng week o month. Monday-Sunday sa Asia/Manila ang linggo. Hindi counted violations ang unreviewed, Reported at dismissed records.'],
 ['Programs at reports','Reports ang bilang ng violation types; distinct students ayon sa current program ang program summaries. Hindi ito violation rates.']]],
 guard:['Guard post at scan results',[
 ['Koneksyon','Suriin ang backend/database at reader. Hiwalay ang internet sa lokal na serbisyo.'],
 ['Mga indicator','Basahin ang legend at pribadong resulta. ENTRY lamang ang scanner; hindi ito pang-exit o occupancy.'],
 ['Public display','Nagbubukas ng hiwalay na tab ang Open scan display. Panatilihing pribado ang case details. Hindi bubuksan ng gabay ang tab para sa iyo.']]],
 report:['Mag-report ng insidente',[
 ['Buksan ang form','Piliin ang New report. Hindi pa ito nagtatala ng report.'],
 ['Tamang estudyante','Hanapin at kumpirmahin ang student number at detalye. Huwag pumili ng hindi kaugnay na estudyante para mag-practice.'],
 ['Suriin bago magsumite','Piliin ang offense o Other. Preliminary lang ang classification. Suriin ang dates at remarks. Nagsa-save ng tunay na report ang Submit report; hindi ito kailangan para sa gabay.']]],
 cases:['Hanapin at suriin ang kaso',[
 ['Case status','Nasa Pending ang unresolved cases. Nananatili sa history ang cleared records. Hindi counted violations ang dismissed.'],
 ['Hanapin ang kaso','Gamitin ang Filters o Clear all. Agad na ina-update ang resulta.'],
 ['Basahin ang history','Buksan lamang ang awtorisadong kaso. Maaaring maging read ang notification kapag binuksan ang tunay na kaso.'],
 ['Awtorisadong aksyon','Discipline Officer lang ang may decision controls sa enabled workflow. Suriin ang severity, judgment at remarks bago Save decision. Hindi nagsa-save ang gabay.']]],
 reports:['Mga disciplinary report',[
 ['Buksan ang reporting','Piliin ang Weekly / monthly report.'],
 ['Piliin ang period','Piliin ang week o month at academic filters. Monday-Sunday sa Asia/Manila ang linggo. Hintayin ang resulta.'],
 ['Unawain bago export','Magkaiba ang reports, pending cases at counted violations. Hindi counted ang dismissed. Para lamang sa awtorisadong gamit ang export; hindi nagda-download ang gabay.']]]
};
