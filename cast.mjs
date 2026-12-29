export const roles=[
 {name:'Sanjaya',title:'The narrator',line:'महाराज, वह कोई साधारण बालक नहीं था। वह अर्जुन का पुत्र था। उसका नाम था... अभिमन्यु।',english:'Your Majesty, he was no ordinary boy. He was Arjuna’s son. His name was… Abhimanyu.',emotion:'sad',label:'Grief',voices:['girish_hi_devotional','anand_hi_documentary','shubh_hi_stories_mixed']},
 {name:'Dhritarashtra',title:'The king',line:'संजय, जब अभिमन्यु ने चक्रव्यूह में प्रवेश किया, तब भीम कहाँ था? उसे अकेला किसने छोड़ दिया?',english:'Sanjaya, when Abhimanyu entered the formation, where was Bhima? Who left him alone?',emotion:'fear',label:'Fear',voices:['ratan_hi_documentary','mahesh_hi_documentary','nachiket_hi_devotional']},
 {name:'Abhimanyu',title:'The warrior',line:'मैं व्यूह का द्वार तोड़ दूँगा। आप सब मेरे पीछे आना। आज मैं पीछे नहीं हटूँगा।',english:'I will break through the formation. Follow me, all of you. Today I will stand my ground.',emotion:'shout',label:'Battle cry',voices:['advait_hi_character','ashok_hi_character','vipul_hi_social']}
]

export const roundTwo=[
 ['mani_hi_devotional','mukul_hi_suspense','tarun_hi_conversational'],
 ['mohit_hi_conversational','aryaman_hi_ads','aditya_hi_conversational'],
 ['rehan_hi_social','sunny_hi_reels','chirag_hi_social']
]

export const finalLine='महाराज... अभिमन्यु उठने का प्रयत्न कर रहा था। पर इस बार... वह उठ नहीं पाया।'
export const lead='महाराज, उस दिन अर्जुन रणभूमि के दूसरे छोर पर थे। तभी द्रोणाचार्य ने चक्रव्यूह की रचना की।'
export const readings=[
 {id:'measured',label:'Measured',text:lead,pace:.84},
 {id:'flowing',label:'Flowing',text:lead.replace('महाराज,','महाराज...').replace('तभी','तभी,'),pace:.98},
 {id:'plain',label:'Neutral',text:finalLine,pace:.9},
 {id:'held',label:'Restrained',text:'<sad>महाराज... अभिमन्यु उठने का प्रयत्न कर रहा था। [SIGH] पर इस बार... वह उठ नहीं पाया।</sad>',pace:.79},
 {id:'break',label:'Breaking down',text:'<sad>महाराज... अभिमन्यु उठने का प्रयत्न कर रहा था। पर इस बार... [CRY] वह... उठ नहीं पाया।</sad>',pace:.87}
]

export const kingVoices=['girish_hi_devotional','ashok_hi_character','mani_hi_devotional','shubh_hi_devotional']
