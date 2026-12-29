import csv,html,argparse
from collections import defaultdict
from decimal import Decimal
from datetime import date
from pathlib import Path
def load(source):
    entries=[]
    with open(source,newline="",encoding="utf-8") as f:
        rd=csv.DictReader(f)
        if set(rd.fieldnames or [])!={"date","category","amount"}:raise ValueError("CSV must have date, category, amount columns")
        for row in rd:
            day=date.fromisoformat(row["date"]);cat=row["category"].strip();a=Decimal(row["amount"])
            if not cat or not a.is_finite() or a<0:raise ValueError("Expected non-negative amounts and category")
            entries.append((day,cat,a))
    return entries
def analyze(source):
    totals=defaultdict(Decimal);days=defaultdict(Decimal)
    for day,cat,a in load(source):
        totals[cat]+=a;days[day.isoformat()]+=a
    return dict(totals),dict(days),sum(1 for _ in load(source))
def summarize(source,budget):
    totals,days,count=analyze(source);months=defaultdict(Decimal)
    for day,a in days.items():months[day[:7]]+=a
    total=sum(totals.values(),Decimal(0));budget=Decimal(str(budget))
    if not budget.is_finite() or budget<0:raise ValueError("Budget must be non-negative")
    return {"total":total,"categories":totals,"days":days,"months":dict(months),"count":count,"average_entry":total/count if count else Decimal(0),"budget":budget,"remaining":budget-total}
def report(source,out,budget=1000):
    q=summarize(source,budget);total=q["total"];esc=html.escape
    def bars(values):
        maxval=max(values.values(),default=Decimal(0));parts=[]
        for cat,a in sorted(values.items(),key=lambda x:x[1],reverse=True):
            width=round(100*float(a/maxval)) if maxval else 0
            parts.append(f"<div class='row'><strong>{esc(cat)}</strong><div class='rail'><div style='width:{width}%'></div></div><span>₹{a:.2f}</span></div>")
        return "".join(parts)
    pct=min(100,round(100*float(total/q["budget"]))) if q["budget"] else 100 if total else 0
    table="".join(f"<tr><td>{esc(day)}</td><td>₹{a:.2f}</td></tr>" for day,a in sorted(q["days"].items()))
    body=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CampusSpend report</title><style>body{{font:16px system-ui;background:#131e31;color:#eaf3f4;max-width:950px;margin:auto;padding:28px}}.card{{background:#233650;border-radius:15px;padding:24px;margin:20px 0}}h1{{font-size:40px;margin-bottom:4px}}.row{{display:flex;gap:12px;align-items:center;margin:18px 0}}.row strong{{width:100px}}.rail{{flex:1;background:#50627a;height:24px;border-radius:5px}}.rail div{{height:100%;background:#5be0b0;border-radius:5px}}span{{min-width:82px;text-align:right}}small{{color:#bcd1d6}}.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}}.metric{{background:#162d46;padding:18px;border-radius:12px}}.metric strong{{display:block;font-size:28px;color:#5be0b0}}table{{width:100%;border-collapse:collapse}}td,th{{text-align:left;border-bottom:1px solid #50627a;padding:10px}}input{{padding:10px;border-radius:6px;background:#fff;color:#162d46}}</style><h1>CampusSpend</h1><small>Fictional sample or user-provided CSV • local analytics, no financial advice</small><div class="card grid"><div class="metric">Total<strong>₹{total:.2f}</strong></div><div class="metric">Entries<strong>{q["count"]}</strong></div><div class="metric">Avg. entry<strong>₹{q["average_entry"]:.2f}</strong></div><div class="metric">Remaining<strong>₹{q["remaining"]:.2f}</strong></div></div><div class="card"><h2>Budget usage</h2><p>Budget ₹{q["budget"]:.2f} · {pct}% used (display capped at 100%)</p><div class="rail"><div style="width:{pct}%;background:#ffa85e"></div></div></div><div class="card"><h2>Category distribution</h2>{bars(q["categories"])}</div><div class="card"><h2>Monthly totals</h2>{bars(q["months"])}</div><div class="card"><h2>Daily breakdown</h2><input id="filter" type="search" placeholder="Search date" aria-label="Filter dates"><table><thead><tr><th>Date</th><th>Amount</th></tr></thead><tbody id="rows">{table}</tbody></table></div><script>document.getElementById('filter').oninput=function(){{for(const row of document.querySelectorAll('#rows tr'))row.hidden=!row.textContent.includes(this.value)}}</script></html>'''
    Path(out).write_text(body,encoding="utf-8");return total
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("csv",nargs="?",default="sample_expenses.csv");p.add_argument("--out",default="report.html");p.add_argument("--budget",default="1000");a=p.parse_args();print("Total: INR",report(a.csv,a.out,a.budget))
