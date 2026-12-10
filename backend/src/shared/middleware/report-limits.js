const rateLimit=require('express-rate-limit');
function reportLimits({limit=10,windowMs=60000}={}){
  const frequency=rateLimit({windowMs,limit,keyGenerator:req=>req.auth.user.id,standardHeaders:'draft-8',legacyHeaders:false,
    message:{success:false,message:'Report request limit reached. Please wait a minute before trying again.',error:{code:'REPORT_RATE_LIMIT'}}});
  const active=new Set();
  function concurrency(req,res,next){
    const key=req.auth.user.id;
    if(active.has(key)){res.set('Retry-After','5');return res.status(429).json({success:false,message:'A report is already being prepared for this account. Wait for it to finish.',error:{code:'REPORT_BUSY'}});}
    active.add(key);
    const release=()=>{active.delete(key);res.off('finish',release);res.off('close',release);};
    res.once('finish',release);res.once('close',release);next();
  }
  return [frequency,concurrency];
}
module.exports={reportLimits};
