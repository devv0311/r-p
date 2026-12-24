// Split versioned PostgreSQL statements for the local-only migration test
// runner. Preserve SQL text and respect quoted strings, nested block comments
// and dollar-quoted function bodies. No arbitrary SQL input from a browser.
export function splitSqlStatements(sql){
  let start=0,i=0,quote=null,dollar=null,comment=0,line=false;
  const result=[];
  while(i<sql.length){
    const ch=sql[i],next=sql[i+1];
    if(line){if(ch==="\n")line=false;i++;continue;}
    if(comment){if(ch==="/"&&next==="*"){comment++;i+=2;}else if(ch==="*"&&next==="/"){comment--;i+=2;}else i++;continue;}
    if(dollar){if(sql.startsWith(dollar,i)){i+=dollar.length;dollar=null;}else i++;continue;}
    if(quote){if(ch===quote){if(next===quote){i+=2;continue;}quote=null;}i++;continue;}
    if(ch==="-"&&next==="-"){line=true;i+=2;continue;}
    if(ch==="/"&&next==="*"){comment=1;i+=2;continue;}
    if(ch==="'"||ch==='"'){quote=ch;i++;continue;}
    if(ch==="$"){
      const match=/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if(match){dollar=match[0];i+=dollar.length;continue;}
    }
    if(ch===";"){const statement=sql.slice(start,i).trim();if(statement)result.push(statement);start=i+1;}
    i++;
  }
  if(quote||dollar||comment)throw Error("Unterminated migration literal");
  if(sql.slice(start).trim())result.push(sql.slice(start).trim());
  return result;
}
