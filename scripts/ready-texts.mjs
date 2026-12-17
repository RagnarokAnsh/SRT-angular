// The READY dashboards' texts in English, Assamese and Hindi, one row per key. The Assamese and
// Hindi were written for the first version and still need checking by a native speaker: they
// are listed in docs/translations/ready-dashboards-to-verify.xlsx.
// Usage: node scripts/ready-texts.mjs   (writes the "ready" group of src/i18n/{en,as,hi}.json
//        and the to-verify sheet)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import writeXlsxFile from 'write-excel-file/node';

const root = fileURLToPath(new URL('..', import.meta.url));

/** [key, English, Assamese, Hindi] */
const TEXTS = [
  ['updated', 'Last updated {{date}}', 'শেষ আপডেট {{date}}', 'पिछला अपडेट {{date}}'],
  ['notAssessed', 'Not assessed', 'আকলন কৰা হোৱা নাই', 'आकलन नहीं हुआ'],
  ['notStarted', 'Not started', 'আৰম্ভ হোৱা নাই', 'शुरू नहीं हुआ'],
  ['close', 'Close', 'বন্ধ কৰক', 'बंद करें'],
  ['view', 'View', 'চাওক', 'देखें'],
  ['ofTotal', '{{n}} of {{total}}', '{{total}} ৰ ভিতৰত {{n}}', '{{total}} में से {{n}}'],
  ['competencyCount', '{{n}} competencies', '{{n}} টা দক্ষতা', '{{n}} दक्षताएँ'],
  ['sessionN', 'A{{n}}', 'A{{n}}', 'आ{{n}}'],
  ['sortedBy', 'Sorted by: {{name}}', 'ক্ৰম: {{name}}', 'क्रम: {{name}}'],
  ['highlights', 'Highlights', 'মুখ্য কথাসমূহ', 'मुख्य बातें'],

  ['level.state', 'State', 'ৰাজ্য', 'राज्य'],
  ['level.district', 'District', 'জিলা', 'ज़िला'],
  ['level.project', 'Project', 'প্ৰকল্প', 'परियोजना'],
  ['level.sector', 'Sector', 'চক্ৰ', 'सेक्टर'],
  ['unit.center', 'Anganwadi centre', 'অংগনৱাড়ী কেন্দ্ৰ', 'आंगनवाड़ी केंद्र'],
  ['unit.sector', 'Sector', 'চক্ৰ', 'सेक्टर'],
  ['unit.project', 'Project', 'প্ৰকল্প', 'परियोजना'],
  ['unit.district', 'District', 'জিলা', 'ज़िला'],
  ['units.center', 'Anganwadi centres', 'অংগনৱাড়ী কেন্দ্ৰসমূহ', 'आंगनवाड़ी केंद्र'],
  ['units.sector', 'Sectors', 'চক্ৰসমূহ', 'सेक्टर'],
  ['units.project', 'Projects', 'প্ৰকল্পসমূহ', 'परियोजनाएँ'],
  ['units.district', 'Districts', 'জিলাসমূহ', 'ज़िले'],
  ['lead.center', 'Anganwadi worker', 'অংগনবাড়ী কৰ্মী', 'आंगनवाड़ी कार्यकर्ता'],
  ['lead.sector', 'Supervisor', 'মুখ্য সেৱিকা', 'पर्यवेक्षक'],
  ['lead.project', 'CDPO', 'শিশু উন্নয়ন প্ৰকল্প বিষয়া', 'बाल विकास परियोजना अधिकारी'],
  ['lead.district', 'DPO', 'জিলা কাৰ্যসূচী বিষয়া', 'ज़िला कार्यक्रम अधिकारी'],
  ['gender.Boy', 'Boy', 'ল’ৰা', 'लड़का'],
  ['gender.Girl', 'Girl', 'ছোৱালী', 'लड़की'],

  ['change.up', 'Improved', 'উন্নতি হৈছে', 'सुधार हुआ'],
  ['change.same', 'Same', 'একে আছে', 'वैसा ही'],
  ['change.down', 'Declined', 'হ্ৰাস পাইছে', 'गिरावट आई'],
  [
    'reason.drop',
    'Went down from {{from}} to {{to}}',
    '{{from}}ৰ পৰা {{to}}লৈ কমিছে',
    '{{from}} से घटकर {{to}}',
  ],
  ['reason.stillBeginning', 'Still at Beginning', 'এতিয়াও আৰম্ভণি স্তৰত', 'अभी भी आरंभिक पर'],
  ['reason.beginning', 'At Beginning', 'আৰম্ভণি স্তৰত', 'आरंभिक पर'],
  [
    'legend.help',
    'Needs help: went down, or at Beginning',
    'সহায়ৰ প্ৰয়োজন: স্তৰ কমিছে, বা আৰম্ভণি স্তৰত',
    'मदद चाहिए: स्तर घटा, या आरंभिक पर',
  ],
  [
    'legend.journey',
    'Level at first → level now',
    'প্ৰথম স্তৰ → এতিয়াৰ স্তৰ',
    'पहला स्तर → अभी का स्तर',
  ],

  ['tiles.total', 'Total children', 'মুঠ শিশু', 'कुल बच्चे'],
  ['tiles.started', 'Assessment started', 'আকলন আৰম্ভ হৈছে', 'आकलन शुरू हुआ'],
  [
    'tiles.schoolReady',
    'School Ready children',
    'বিদ্যালয়লৈ যাবলৈ সাজু শিশু',
    'स्कूल के लिए तैयार बच्चे',
  ],
  ['tiles.needHelp', 'Children needing help', 'সহায়ৰ প্ৰয়োজন থকা শিশু', 'मदद चाहने वाले बच्चे'],
  ['tiles.share', '{{percent}}% of children', 'শিশুৰ {{percent}}%', '{{percent}}% बच्चे'],

  [
    'hint.children.level',
    'Tap a part of the bar to list those children.',
    'সেই শিশুসকলৰ তালিকা চাবলৈ বাৰৰ এটা অংশত টিপক।',
    'उन बच्चों की सूची देखने के लिए पट्टी के किसी हिस्से पर टैप करें।',
  ],
  [
    'hint.children.competency',
    'Tap a competency to see which children need help in it.',
    'কোনবোৰ শিশুক সহায়ৰ প্ৰয়োজন চাবলৈ এটা দক্ষতাত টিপক।',
    'किन बच्चों को उसमें मदद चाहिए, यह देखने के लिए किसी दक्षता पर टैप करें।',
  ],
  [
    'hint.units.level',
    'Tap a part of the bar to see where those children are.',
    'সেই শিশুসকল ক’ত আছে চাবলৈ বাৰৰ এটা অংশত টিপক।',
    'वे बच्चे कहाँ हैं, यह देखने के लिए पट्टी के किसी हिस्से पर टैप करें।',
  ],
  [
    'hint.units.competency',
    'Tap a competency to see where children need help in it.',
    'ক’ত শিশুক সেই দক্ষতাত সহায়ৰ প্ৰয়োজন চাবলৈ টিপক।',
    'कहाँ बच्चों को उस दक्षता में मदद चाहिए, यह देखने के लिए टैप करें।',
  ],

  ['how.title', 'How children are doing', 'শিশুসকলৰ অৱস্থা', 'बच्चे कैसा कर रहे हैं'],
  [
    'how.listsTitle',
    'How these numbers are made',
    'এই সংখ্যাবোৰ কেনেকৈ উলিওৱা হয়',
    'ये संख्याएँ कैसे बनती हैं',
  ],
  [
    'how.help',
    'A competency needs help when its latest level is Beginning, or when it went down since the assessment before.',
    'কোনো দক্ষতাৰ শেহতীয়া স্তৰ আৰম্ভণি হ’লে, বা আগৰ আকলনতকৈ স্তৰ কমিলে, সেই দক্ষতাত সহায়ৰ প্ৰয়োজন।',
    'किसी दक्षता में मदद चाहिए जब उसका नवीनतम स्तर आरंभिक हो, या पिछले आकलन से स्तर घटा हो।',
  ],
  [
    'how.ready',
    'A child is School Ready when every competency is at School Ready.',
    'সকলো দক্ষতা “বিদ্যালয়লৈ যাবলৈ সাজু” স্তৰত থাকিলেহে শিশু বিদ্যালয়লৈ যাবলৈ সাজু।',
    'बच्चा स्कूल के लिए तैयार तब है जब हर दक्षता “स्कूल के लिए तैयार” स्तर पर हो।',
  ],
  [
    'how.level',
    "A child's level is the middle level of the competencies assessed.",
    'শিশুৰ স্তৰ হৈছে আকলন কৰা দক্ষতাসমূহৰ মাজৰ স্তৰ।',
    'बच्चे का स्तर आकलन की गई दक्षताओं का बीच वाला स्तर है।',
  ],
  [
    'how.children',
    'Children who need the most help: those needing help in the most competencies come first.',
    'আটাইতকৈ বেছি সহায়ৰ প্ৰয়োজন থকা শিশু: আটাইতকৈ বেছি দক্ষতাত সহায় লগা শিশু প্ৰথমে।',
    'सबसे ज़्यादा मदद चाहने वाले बच्चे: जिन्हें सबसे ज़्यादा दक्षताओं में मदद चाहिए, वे पहले।',
  ],
  [
    'how.domains',
    'Domains: how many children need help in at least one competency of the domain, with the competency most children need help in.',
    'ক্ষেত্ৰ: কিমান শিশুক ক্ষেত্ৰটোৰ অন্ততঃ এটা দক্ষতাত সহায়ৰ প্ৰয়োজন, আৰু আটাইতকৈ বেছি শিশুক সহায় লগা দক্ষতা।',
    'क्षेत्र: कितने बच्चों को क्षेत्र की कम से कम एक दक्षता में मदद चाहिए, और वह दक्षता जिसमें सबसे ज़्यादा बच्चों को मदद चाहिए।',
  ],
  [
    'how.top',
    'Top: the highest share of School Ready children (School Ready children ÷ all children).',
    'শীৰ্ষ: বিদ্যালয়লৈ যাবলৈ সাজু শিশুৰ আটাইতকৈ বেছি অংশ (সাজু শিশু ÷ মুঠ শিশু)।',
    'शीर्ष: स्कूल के लिए तैयार बच्चों का सबसे बड़ा हिस्सा (तैयार बच्चे ÷ कुल बच्चे)।',
  ],
  [
    'how.attention',
    'Need attention: the highest share of children needing help.',
    'মনোযোগৰ প্ৰয়োজন: সহায়ৰ প্ৰয়োজন থকা শিশুৰ আটাইতকৈ বেছি অংশ।',
    'ध्यान चाहिए: मदद चाहने वाले बच्चों का सबसे बड़ा हिस्सा।',
  ],

  [
    'helpCompetencies.title',
    'Competencies where children need help',
    'যিবোৰ দক্ষতাত শিশুক সহায়ৰ প্ৰয়োজন',
    'दक्षताएँ जिनमें बच्चों को मदद चाहिए',
  ],
  [
    'helpCompetencies.empty',
    'No child needs help right now.',
    'এতিয়া কোনো শিশুক সহায়ৰ প্ৰয়োজন নাই।',
    'अभी किसी बच्चे को मदद की ज़रूरत नहीं है।',
  ],
  [
    'progress.title',
    'Progress since first checked',
    'প্ৰথম আকলনৰ পৰা প্ৰগতি',
    'पहले आकलन से प्रगति',
  ],
  ['progress.first', 'When first checked', 'প্ৰথম আকলনৰ সময়ত', 'पहले आकलन के समय'],
  ['progress.now', 'Now', 'এতিয়া', 'अब'],
  [
    'progress.moved',
    'Children above Beginning: {{first}} when first checked, {{now}} now.',
    'আৰম্ভণিতকৈ ওপৰৰ শিশু: প্ৰথমতে {{first}}, এতিয়া {{now}}।',
    'आरंभिक से ऊपर बच्चे: पहले {{first}}, अब {{now}}।',
  ],
  [
    'domains.title',
    'Domains where children struggle most',
    'যিবোৰ ক্ষেত্ৰত শিশুৰ আটাইতকৈ বেছি অসুবিধা',
    'क्षेत्र जिनमें बच्चों को सबसे ज़्यादा कठिनाई है',
  ],
  ['domains.hardest', 'Hardest competency', 'আটাইতকৈ কঠিন দক্ষতা', 'सबसे कठिन दक्षता'],
  [
    'mostHelp.title',
    'Children who need the most help',
    'আটাইতকৈ বেছি সহায়ৰ প্ৰয়োজন থকা শিশু',
    'सबसे ज़्यादा मदद चाहने वाले बच्चे',
  ],
  [
    'mostHelp.competencies',
    'Competencies needing help',
    'সহায়ৰ প্ৰয়োজন থকা দক্ষতা',
    'मदद वाली दक्षताएँ',
  ],
  [
    'mostHelp.empty',
    'No child needs help right now.',
    'এতিয়া কোনো শিশুক সহায়ৰ প্ৰয়োজন নাই।',
    'अभी किसी बच्चे को मदद की ज़रूरत नहीं है।',
  ],
  [
    'filter.needHelpIn',
    'Need help in {{name}}',
    '{{name}}ত সহায়ৰ প্ৰয়োজন',
    '{{name}} में मदद चाहिए',
  ],

  ['centre.listTitle', 'List of children', 'শিশুৰ তালিকা', 'बच्चों की सूची'],
  ['centre.assessed', 'Competencies assessed', 'আকলন কৰা দক্ষতা', 'आकलन की गई दक्षताएँ'],
  ['centre.needHelp', 'Need help', 'সহায়ৰ প্ৰয়োজন', 'मदद चाहिए'],
  ['centre.noMatch', 'No children match.', 'কোনো শিশু মিল নাখায়।', 'कोई बच्चा मेल नहीं खाता।'],
  ['centre.worker', 'Worker: {{name}}', 'কৰ্মী: {{name}}', 'कार्यकर्ता: {{name}}'],

  ['child.back', 'All children', 'সকলো শিশু', 'सभी बच्चे'],
  ['child.record', 'Record assessment', 'আকলন লিখক', 'आकलन दर्ज करें'],
  ['child.tiles.assessed', 'Competencies assessed', 'আকলন কৰা দক্ষতা', 'आकलन की गई दक्षताएँ'],
  ['child.tiles.improved', 'Showed improvement', 'উন্নতি দেখুওৱা', 'सुधार दिखा'],
  ['child.tiles.help', 'Require intervention', 'সহায়ৰ প্ৰয়োজন', 'हस्तक्षेप ज़रूरी'],
  [
    'child.assessedTitle',
    'All competencies and their latest level',
    'সকলো দক্ষতা আৰু সিহঁতৰ শেহতীয়া স্তৰ',
    'सभी दक्षताएँ और उनका नवीनतम स्तर',
  ],
  [
    'child.improvedTitle',
    'Competencies that improved since first assessed',
    'প্ৰথম আকলনৰ পৰা উন্নতি হোৱা দক্ষতা',
    'पहले आकलन से सुधरी दक्षताएँ',
  ],
  [
    'child.noImproved',
    'No competency has improved yet. Improvement shows after two assessments.',
    'এতিয়ালৈকে কোনো দক্ষতাৰ উন্নতি হোৱা নাই। দুটা আকলনৰ পিছত উন্নতি দেখা যায়।',
    'अभी तक किसी दक्षता में सुधार नहीं हुआ। सुधार दो आकलनों के बाद दिखता है।',
  ],
  [
    'child.domainsTitle',
    'Competencies by domain',
    'ক্ষেত্ৰ অনুসৰি দক্ষতা',
    'क्षेत्र के अनुसार दक्षताएँ',
  ],
  ['child.helpTitle', 'Areas of intervention', 'হস্তক্ষেপৰ ক্ষেত্ৰসমূহ', 'हस्तक्षेप के क्षेत्र'],
  [
    'child.noHelp',
    'No competency needs help right now.',
    'এতিয়া কোনো দক্ষতাত সহায়ৰ প্ৰয়োজন নাই।',
    'अभी किसी दक्षता में मदद की ज़रूरत नहीं है।',
  ],

  [
    'area.loading',
    'Loading centres: {{done}} of {{total}}',
    'কেন্দ্ৰ লোড হৈ আছে: {{total}} ৰ ভিতৰত {{done}}',
    'केंद्र लोड हो रहे हैं: {{total}} में से {{done}}',
  ],
  [
    'area.empty',
    'No Anganwadi centres were found in this area yet.',
    'এই অঞ্চলত এতিয়ালৈকে কোনো অংগনৱাড়ী কেন্দ্ৰ পোৱা নগ’ল।',
    'इस क्षेत्र में अभी तक कोई आंगनवाड़ी केंद्र नहीं मिला।',
  ],
  [
    'area.failed',
    '{{n}} centres could not be loaded and are left out. Use Refresh to try again.',
    '{{n}} টা কেন্দ্ৰ লোড কৰিব পৰা নগ’ল, সেইবোৰ বাদ দিয়া হৈছে। পুনৰ চেষ্টা কৰিবলৈ ৰিফ্ৰেছ কৰক।',
    '{{n}} केंद्र लोड नहीं हो सके और छोड़ दिए गए। फिर से कोशिश करने के लिए ताज़ा करें।',
  ],
  ['area.noMatch', 'Nothing matches.', 'একো মিল নাখায়।', 'कुछ भी मेल नहीं खाता।'],
  [
    'area.list.center',
    'List of Anganwadi centres',
    'অংগনৱাড়ী কেন্দ্ৰৰ তালিকা',
    'आंगनवाड़ी केंद्रों की सूची',
  ],
  ['area.list.sector', 'List of sectors', 'চক্ৰৰ তালিকা', 'सेक्टरों की सूची'],
  ['area.list.project', 'List of projects', 'প্ৰকল্পৰ তালিকা', 'परियोजनाओं की सूची'],
  ['area.list.district', 'List of districts', 'জিলাৰ তালিকা', 'ज़िलों की सूची'],
  [
    'highlight.empty',
    'Nothing to show yet.',
    'এতিয়ালৈকে দেখুৱাবলৈ একো নাই।',
    'अभी दिखाने को कुछ नहीं है।',
  ],
  ['highlight.readyShare', '% School Ready', '% সাজু', '% तैयार'],
  ['highlight.helpShare', '% needing help', '% সহায়ৰ প্ৰয়োজন', '% मदद चाहिए'],
  [
    'highlight.top.center',
    'Top Anganwadi centres',
    'শীৰ্ষ অংগনৱাড়ী কেন্দ্ৰ',
    'शीर्ष आंगनवाड़ी केंद्र',
  ],
  ['highlight.top.sector', 'Top sectors', 'শীৰ্ষ চক্ৰ', 'शीर्ष सेक्टर'],
  ['highlight.top.project', 'Top projects', 'শীৰ্ষ প্ৰকল্প', 'शीर्ष परियोजनाएँ'],
  ['highlight.top.district', 'Top districts', 'শীৰ্ষ জিলা', 'शीर्ष ज़िले'],
  [
    'highlight.attention.center',
    'Centres that need attention',
    'মনোযোগৰ প্ৰয়োজন থকা কেন্দ্ৰ',
    'ध्यान चाहने वाले केंद्र',
  ],
  [
    'highlight.attention.district',
    'Districts that need attention',
    'মনোযোগৰ প্ৰয়োজন থকা জিলা',
    'ध्यान चाहने वाले ज़िले',
  ],

  ['report.button', 'Download report', 'প্ৰতিবেদন ডাউনলোড কৰক', 'रिपोर्ट डाउनलोड करें'],
  ['report.done', 'The report was downloaded.', 'প্ৰতিবেদন ডাউনলোড হ’ল।', 'रिपोर्ट डाउनलोड हो गई।'],
  [
    'report.failed',
    "Couldn't create the report. Please try again.",
    'প্ৰতিবেদন তৈয়াৰ কৰিব পৰা নগ’ল। অনুগ্ৰহ কৰি পুনৰ চেষ্টা কৰক।',
    'रिपोर्ट नहीं बन सकी। कृपया फिर से कोशिश करें।',
  ],
  ['report.yes', 'Yes', 'হয়', 'हाँ'],
  ['report.no', 'No', 'নহয়', 'नहीं'],
  ['report.child', 'Child', 'শিশু', 'बच्चा'],
  ['report.details', 'Details', 'বিৱৰণ', 'विवरण'],
  ['report.atGlance', 'At a glance', 'এক নজৰত', 'एक नज़र में'],
  ['report.reportDate', 'Report date', 'প্ৰতিবেদনৰ তাৰিখ', 'रिपोर्ट की तारीख'],
  ['report.symbol', 'Symbol', 'চিন', 'चिह्न'],
  ['report.childName', 'Child name', 'শিশুৰ নাম', 'बच्चे का नाम'],
  ['report.gender', 'Gender', 'লিঙ্গ', 'लिंग'],
  ['report.age', 'Age', 'বয়স', 'उम्र'],
  ['report.centre', 'Anganwadi centre', 'অংগনৱাড়ী কেন্দ্ৰ', 'आंगनवाड़ी केंद्र'],
  ['report.worker', 'Anganwadi worker', 'অংগনবাড়ী কৰ্মী', 'आंगनवाड़ी कार्यकर्ता'],
  ['report.sector', 'Sector', 'চক্ৰ', 'सेक्टर'],
  ['report.project', 'Project', 'প্ৰকল্প', 'परियोजना'],
  ['report.district', 'District', 'জিলা', 'ज़िला'],
  ['report.state', 'State', 'ৰাজ্য', 'राज्य'],
  [
    'report.checkedOf',
    'Competencies assessed (of {{total}})',
    'আকলন কৰা দক্ষতা ({{total}} ৰ ভিতৰত)',
    'आकलन की गई दक्षताएँ ({{total}} में से)',
  ],
  ['report.levelNow', 'Level now', 'এতিয়াৰ স্তৰ', 'अभी का स्तर'],
  ['report.levelFirst', 'Level when first checked', 'প্ৰথম আকলনৰ স্তৰ', 'पहले आकलन का स्तर'],
  ['report.lastAssessment', 'Last assessment', 'শেষ আকলন', 'पिछला आकलन'],
  ['report.lastUpdated', 'Last updated', 'শেষ আপডেট', 'पिछला अपडेट'],
  ['report.daysSince', 'Days since last update', 'শেষ আপডেটৰ পৰা দিন', 'पिछले अपडेट से दिन'],
  ['report.byDomain', 'By domain', 'ক্ষেত্ৰ অনুসৰি', 'क्षेत्र के अनुसार'],
  ['report.domain', 'Domain', 'ক্ষেত্ৰ', 'क्षेत्र'],
  ['report.competency', 'Competency', 'দক্ষতা', 'दक्षता'],
  ['report.totalCompetencies', 'Total competencies', 'মুঠ দক্ষতা', 'कुल दक्षताएँ'],
  ['report.assessed', 'Assessed', 'আকলন কৰা', 'आकलन हुआ'],
  ['report.levelRow', 'Level', 'স্তৰ', 'स्तर'],
  ['report.dateRow', 'Date', 'তাৰিখ', 'तारीख'],
  ['report.assessments', 'No. of assessments', 'আকলনৰ সংখ্যা', 'आकलनों की संख्या'],
  ['report.latestLevel', 'Latest level', 'শেহতীয়া স্তৰ', 'नवीनतम स्तर'],
  ['report.firstLevel', 'First level', 'প্ৰথম স্তৰ', 'पहला स्तर'],
  [
    'report.comparison',
    'Comparative analysis (Baseline vs Endline)',
    'তুলনামূলক বিশ্লেষণ (প্ৰাৰম্ভিক বনাম অন্তিম)',
    'तुलनात्मक विश्लेषण (बेसलाइन बनाम एंडलाइन)',
  ],
  ['report.needsHelp', 'Intervention required', 'হস্তক্ষেপৰ প্ৰয়োজন', 'हस्तक्षेप आवश्यक'],
  ['report.required', 'Required', 'প্ৰয়োজন', 'आवश्यक'],
  ['report.notRequired', 'Not required', 'প্ৰয়োজন নাই', 'आवश्यक नहीं'],
  ['report.nature', 'Nature of intervention', 'হস্তক্ষেপৰ ধৰণ', 'हस्तक्षेप का प्रकार'],
  ['report.legend', 'Legend', 'সংকেত', 'संकेत'],
  ['report.firstAssessment', 'First assessment', 'প্ৰথম আকলন', 'पहला आकलन'],
  ['report.baseline', 'Baseline', 'প্ৰাৰম্ভিক (বেছলাইন)', 'बेसलाइन'],
  ['report.latestAssessment', 'Latest assessment', 'শেহতীয়া আকলন', 'नवीनतम आकलन'],
  ['report.endline', 'Endline', 'অন্তিম (এণ্ডলাইন)', 'एंडलाइन'],
  ['report.reason', 'Reason', 'কাৰণ', 'कारण'],
  ['report.actionTaken', 'Action taken', 'লোৱা ব্যৱস্থা', 'की गई कार्रवाई'],
  ['report.followUp', 'Follow-up date', 'পৰৱৰ্তী তাৰিখ', 'फ़ॉलो-अप की तारीख'],
  ['report.status', 'Status', 'স্থিতি', 'स्थिति'],
  ['report.level', 'Level', 'স্তৰ', 'स्तर'],
  ['report.boys', 'Boys', 'ল’ৰা', 'लड़के'],
  ['report.girls', 'Girls', 'ছোৱালী', 'लड़कियाँ'],
  ['report.fully', 'Fully assessed', 'সম্পূৰ্ণ আকলন কৰা', 'पूरा आकलन हुआ'],
  [
    'report.schoolReadyShare',
    '% School Ready children',
    '% বিদ্যালয়লৈ যাবলৈ সাজু শিশু',
    '% स्कूल के लिए तैयार बच्चे',
  ],
  [
    'report.needHelpShare',
    '% children needing help',
    '% সহায়ৰ প্ৰয়োজন থকা শিশু',
    '% मदद चाहने वाले बच्चे',
  ],
  [
    'report.competenciesNeedingHelp',
    'Competencies needing help',
    'সহায়ৰ প্ৰয়োজন থকা দক্ষতা',
    'मदद वाली दक्षताएँ',
  ],
  ['report.improved', 'Competencies improved', 'উন্নতি হোৱা দক্ষতা', 'सुधरी दक्षताएँ'],
  ['report.declined', 'Competencies gone down', 'স্তৰ কমা দক্ষতা', 'घटी दक्षताएँ'],
  [
    'report.centresNeedingHelp',
    'Centres with children needing help',
    'সহায়ৰ প্ৰয়োজন থকা শিশু থকা কেন্দ্ৰ',
    'मदद चाहने वाले बच्चों वाले केंद्र',
  ],
  [
    'report.staleCentres',
    'Centres not updated in {{days}} days',
    '{{days}} দিনত আপডেট নোহোৱা কেন্দ্ৰ',
    '{{days}} दिनों में अपडेट न हुए केंद्र',
  ],
  ['report.sheet.summary', 'Summary', 'সাৰাংশ', 'सारांश'],
  ['report.sheet.overview', 'Overview', 'সামগ্ৰিক', 'अवलोकन'],
  ['report.sheet.children', 'Children', 'শিশু', 'बच्चे'],
  ['report.sheet.assessment', 'Assessment', 'আকলন', 'आकलन'],
  ['report.sheet.intervention', 'Intervention', 'হস্তক্ষেপ', 'हस्तक्षेप'],
  ['report.sheet.centres', 'Centres', 'কেন্দ্ৰ', 'केंद्र'],
  ['report.sheet.projects', 'Projects', 'প্ৰকল্প', 'परियोजनाएँ'],
  ['report.sheet.districts', 'Districts', 'জিলা', 'ज़िले'],
  ['report.sheet.sectorsChildren', 'Sectors - children', 'চক্ৰ - শিশু', 'सेक्टर - बच्चे'],
  ['report.sheet.sectorsAssessment', 'Sectors - assessment', 'চক্ৰ - আকলন', 'सेक्टर - आकलन'],
  [
    'report.sheet.sectorsIntervention',
    'Sectors - intervention',
    'চক্ৰ - হস্তক্ষেপ',
    'सेक्टर - हस्तक्षेप',
  ],
];

function tree(column) {
  const out = {};
  for (const row of TEXTS) {
    const parts = row[0].split('.');
    let node = out;
    for (const part of parts.slice(0, -1)) node = node[part] ??= {};
    node[parts.at(-1)] = row[column];
  }
  return out;
}

for (const [code, column] of [
  ['en', 1],
  ['as', 2],
  ['hi', 3],
]) {
  const file = join(root, `src/i18n/${code}.json`);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  json.ready = tree(column);
  writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
}

const bold = (value) => ({ value, fontWeight: 'bold' });
const cell = (value) => ({ value, type: String, wrap: true });
const howTo = [
  [bold('READY dashboards: Assamese and Hindi texts to check')],
  [],
  [
    cell(
      'These texts were added for the new READY dashboards (child, Anganwadi centre, Supervisor, CDPO, DPO and State pages, and their Excel reports). The Assamese and Hindi were written by the developers and have not been checked by a native speaker yet.',
    ),
  ],
  [
    cell(
      'Please read each row and, if it is wrong or sounds unnatural, write the right text in the "Your correction" column. Leave it empty when it is right. Keep the words inside {{ }} exactly as they are: the app puts a number or a name there.',
    ),
  ],
];
const rows = [
  [
    bold('English'),
    bold('Assamese in the app now'),
    bold('Your correction (Assamese)'),
    bold('Hindi in the app now'),
    bold('Your correction (Hindi)'),
    bold('Key (do not change)'),
  ],
  ...TEXTS.map(([key, en, as, hi]) => [
    cell(en),
    cell(as),
    null,
    cell(hi),
    null,
    cell(`ready.${key}`),
  ]),
];
await writeXlsxFile([howTo, rows], {
  sheets: ['How to fill', 'READY texts to check'],
  columns: [
    [{ width: 110 }],
    [{ width: 45 }, { width: 45 }, { width: 35 }, { width: 45 }, { width: 35 }, { width: 32 }],
  ],
  filePath: join(root, 'docs/translations/ready-dashboards-to-verify.xlsx'),
});
console.log(
  `Wrote ${TEXTS.length} texts to src/i18n and docs/translations/ready-dashboards-to-verify.xlsx`,
);
