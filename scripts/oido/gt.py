import json,numpy as np; from sklearn.neural_network import MLPClassifier; from sklearn.linear_model import LogisticRegression; from sklearn.preprocessing import StandardScaler; from sklearn.metrics import confusion_matrix,classification_report
D=json.load(open('gf.json')); K=np.array([d[0] for d in D]); Yv=np.array([d[1] for d in D]); X=np.array([d[3] for d in D]); te=np.isin(K,['green','emily']); s=StandardScaler().fit(X[~te])
for m in (LogisticRegression(max_iter=3000,class_weight='balanced'),MLPClassifier((14,),alpha=.05,max_iter=600,random_state=0)):
    m.fit(s.transform(X[~te]),Yv[~te]); p=m.predict(s.transform(X[te])); print(m.classes_); print(confusion_matrix(Yv[te],p)); print(classification_report(Yv[te],p,digits=2).split('\n')[2:5])
P=m.predict_proba(s.transform(X)); 
def tira(idx,th,k=3):
    out=[]; 
    for i in idx: 
        J=[j for j in range(max(idx[0],i-k),min(idx[-1],i+k)+1) if P[j,2]<.5]; w=np.array([1/(1+abs(j-i)) for j in J]); r=(w*np.array([np.log((P[j,0]+.02)/(P[j,1]+.02)) for j in J])).sum()/w.sum() if J else -9
        out.append('x' if P[i,2]>=.6 else 'm' if r>th else 'n')
    return out
ix=np.flatnonzero(te)
for k in (0,2,3,4):
  for th in (0,.4,.8,1.2):
    q=np.array(tira(list(ix),th,k)); y=Yv[ix]; f=lambda c:(round(float((y[q==c]==c).mean()),2),round(float((q[y==c]==c).mean()),2)); print(k,th,'palma P/R',f('m'),'muerta',f('x'))
print(json.dumps(dict(m=s.mean_.round(4).tolist(),d=s.scale_.round(4).tolist(),w1=m.coefs_[0].round(3).tolist(),b1=m.intercepts_[0].round(3).tolist(),w2=m.coefs_[1].round(3).tolist(),b2=m.intercepts_[1].round(3).tolist()))[:80])
json.dump(dict(m=s.mean_.round(4).tolist(),d=s.scale_.round(4).tolist(),w=m.coefs_[0].round(3).tolist(),b=m.intercepts_[0].round(3).tolist(),v=m.coefs_[1].round(3).tolist(),c=m.intercepts_[1].round(3).tolist()),open('ap.json','w'),separators=(',',':'))
