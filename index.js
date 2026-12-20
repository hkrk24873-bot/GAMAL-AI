require('dotenv').config();
const express = require('express');

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = process.env.PORT || 3000;
const MODEL = 'openai/gpt-oss-20b';

app.get('/', (req, res) => {
res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GAMAL AI</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#090909;color:white;font-family:Arial}
header{text-align:center;padding:20px;color:#e7bd59;font-size:27px;font-weight:bold}
main{max-width:800px;margin:auto;padding:12px}
#chat{height:65vh;overflow-y:auto;border:1px solid #51401e;border-radius:15px;padding:14px;background:#111}
.msg{padding:13px;margin:12px 0;border-radius:12px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}
.user{background:#29220f}
.ai{background:#1b1b1b;border:1px solid #51401e}
form{display:flex;gap:8px;margin-top:12px}
textarea{flex:1;min-width:0;background:#171717;color:white;border:1px solid #80652d;border-radius:12px;padding:13px;font-size:16px}
button{background:#e7bd59;color:#111;border:0;border-radius:12px;padding:12px 17px;font-weight:bold}
button:disabled{opacity:.5}
#newChat{margin-top:12px;background:#29220f;color:#e7bd59;border:1px solid #80652d}
footer{text-align:center;color:#888;margin:18px;font-size:12px}
</style>
</head>
<body>
<header>✦ GAMAL AI ✦</header>
<main>
<div id="chat">
<div class="msg ai">مرحباً بك! أنا GAMAL AI. أستطيع متابعة سياق محادثتنا. كيف أساعدك؟</div>
</div>
<form id="form">
<textarea id="question" rows="2" placeholder="اكتب سؤالك هنا..." required></textarea>
<button id="send">إرسال</button>
</form>
<button id="newChat">محادثة جديدة</button>
</main>
<footer>GAMAL AI - مساعدك الذكي</footer>

<script>
const form=document.getElementById('form');
const input=document.getElementById('question');
const chat=document.getElementById('chat');
const send=document.getElementById('send');
const newChat=document.getElementById('newChat');

let history=[];

function addMessage(text,kind){
 const div=document.createElement('div');
 div.className='msg '+kind;
 div.textContent=text;
 chat.appendChild(div);
 chat.scrollTop=chat.scrollHeight;
}

form.addEventListener('submit',async e=>{
 e.preventDefault();
 const question=input.value.trim();
 if(!question)return;

 addMessage(question,'user');
 input.value='';
 send.disabled=true;
 send.textContent='جاري التفكير...';

 const updatedHistory=[
  ...history,
  {role:'user',content:question}
 ];

 try{
  const response=await fetch('/ask',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({messages:updatedHistory})
  });

  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'حدث خطأ');

  history=[
   ...updatedHistory,
   {role:'assistant',content:data.answer}
  ];

  addMessage(data.answer,'ai');
 }catch(error){
  addMessage('تعذر الحصول على الإجابة: '+error.message,'ai');
 }

 send.disabled=false;
 send.textContent='إرسال';
 input.focus();
});

newChat.addEventListener('click',()=>{
 history=[];
 chat.innerHTML='';
 addMessage('بدأت محادثة جديدة. كيف أساعدك؟','ai');
});

</script>
</body>
</html>`);
});

app.post('/ask', async (req,res)=>{
 try{
  const messages=req.body.messages;

  if(!Array.isArray(messages)||messages.length===0){
   return res.status(400).json({error:'أرسل سؤالاً صحيحاً.'});
  }

  if(messages.length>21){
   return res.status(400).json({error:'المحادثة طويلة. ابدأ محادثة جديدة.'});
  }

  const safeMessages=messages.map(m=>{
   if(!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'){
    throw new Error('صيغة الرسائل غير صحيحة.');
   }
   return {role:m.role,content:m.content.slice(0,8000)};
  });

  if(!process.env.GROQ_API_KEY){
   return res.status(500).json({error:'مفتاح Groq غير موجود في ملف .env'});
  }

  const response=await fetch(
   'https://api.groq.com/openai/v1/chat/completions',
   {
    method:'POST',
    headers:{
     'Authorization':'Bearer '+process.env.GROQ_API_KEY,
     'Content-Type':'application/json'
    },
    body:JSON.stringify({
     model:MODEL,
     messages:[
      {
       role:'system',
       content:'أنت GAMAL AI، مساعد ذكي ومفيد. تذكر سياق المحادثة السابقة في هذه الجلسة. أجب بوضوح ودقة، واستخدم العربية عندما يكتب المستخدم بالعربية. ساعد في البرمجة وإنشاء المواقع والتطبيقات والتعلم. لا تخترع معلومات، ووضح عندما لا تعرف.'
      },
      ...safeMessages
     ],
     temperature:0.7,
     max_completion_tokens:1500
    }),
    signal:AbortSignal.timeout(60000)
   }
  );

  const data=await response.json();

  if(!response.ok){
   console.error('Groq error:',data);
   return res.status(response.status).json({
    error:data.error?.message||'خطأ من خدمة الذكاء الاصطناعي.'
   });
  }

  const answer=data.choices?.[0]?.message?.content;

  if(!answer){
   return res.status(502).json({error:'لم تصل إجابة.'});
  }

  res.json({answer});

 }catch(error){
  console.error(error);
  res.status(500).json({
   error:error.name==='TimeoutError'
    ?'انتهى وقت الانتظار.'
    :error.message||'تعذر الاتصال بالخدمة.'
  });
 }
});

app.listen(PORT,'0.0.0.0',()=>{
 console.log('GAMAL AI يعمل على المنفذ '+PORT);
});
