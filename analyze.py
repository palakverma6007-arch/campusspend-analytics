import csv,html,argparse
from collections import defaultdict
from decimal import Decimal,InvalidOperation
from datetime import date
from pathlib import Path
def analyze(source):
    totals=defaultdict(Decimal);days=defaultdict(Decimal);count=0
    with open(source,newline="",encoding="utf-8") as f:
        rd=csv.DictReader(f)
        if set(rd.fieldnames or [])!={"date","category","amount"}:raise ValueError("CSV must have date, category, amount columns")
        for row in rd:
            day=date.fromisoformat(row["date"]).isoformat();cat=row["category"].strip()
            a=Decimal(row["amount"])
            if not cat or not a.is_finite() or a<0:raise ValueError("Expected non-negative amounts and category")
            totals[cat]+=a;days[day]+=a;count+=1
    return dict(totals),dict(days),count
def report(source,out):
    totals,days,count=analyze(source);total=sum(totals.values(),Decimal(0)); bars=[]
    for cat,a in sorted(totals.items(),key=lambda x:x[1],reverse=True):
        width=round(100*float(a/total)) if total else 0;bars.append(f"<div class='row'><strong>{html.escape(cat)}</strong><div class='rail'><div style='width:{width}%'></div></div><span>₹{a:.2f}</span></div>")
    body=f'''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CampusSpend report</title><style>body{{font:16px system-ui;background:#131e31;color:#eaf3f4;max-width:800px;margin:auto;padding:28px}}.card{{background:#233650;border-radius:15px;padding:24px;margin:20px 0}}h1{{font-size:40px}}.row{{display:flex;gap:12px;align-items:center;margin:18px 0}}.row strong{{width:100px}}.rail{{flex:1;background:#50627a;height:24px;border-radius:5px}}.rail div{{height:100%;background:#5be0b0;border-radius:5px}}span{{min-width:82px;text-align:right}}small{{color:#bcd1d6}}</style><h1>CampusSpend</h1><small>Sample data analytics • not a claim of actual student expenses</small><div class="card"><h2>Total ₹{total:.2f}</h2><p>{count} entries • {len(days)} days • {len(totals)} categories</p></div><div class="card"><h2>Spending by category</h2>{''.join(bars)}</div>'''
    Path(out).write_text(body,encoding="utf-8");return total
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("csv",nargs="?",default="sample_expenses.csv");p.add_argument("--out",default="report.html");a=p.parse_args();print("Total: INR",report(a.csv,a.out))
