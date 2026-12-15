import random, datetime as dt
from openpyxl import Workbook
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.styles import PatternFill, Font, Alignment
random.seed(7)
names=["Silas","Freya","Thea","Sebastian","Nicolaj","Liam","Chris","Julia"]
# availability probability per person (Thea is rarely free, like in the screenshot)
prob={"Silas":.7,"Freya":.45,"Thea":.12,"Sebastian":.5,"Nicolaj":.5,"Liam":.75,"Chris":.65,"Julia":.3}
wd=["Mandag","Tirsdag","Onsdag","Torsdag","Fredag","Lørdag","Søndag"]
wb=Workbook(); ws=wb.active; ws.title="Januar 2027"
ws["A1"]="Customer Support – tilgængelighed januar 2027"; ws["A1"].font=Font(bold=True,size=13)
ws["A2"]="Vælg Ja eller Nej i din kolonne for hver dato (dropdown). Antal på vagt er normalt 2 – skriv 3 på helligdage/travle dage."
hdr=["Dato","Ugedag"]+names+["Antal Ja","Antal Nej","Antal på vagt"]
for i,h in enumerate(hdr,1):
    c=ws.cell(4,i,h); c.font=Font(bold=True,color="FFFFFF"); c.fill=PatternFill("solid",fgColor="1F3864"); c.alignment=Alignment(horizontal="center")
dv=DataValidation(type="list",formula1='"Ja,Nej"',allow_blank=False); ws.add_data_validation(dv)
green=PatternFill("solid",fgColor="C6EFCE"); red=PatternFill("solid",fgColor="FFC7CE")
d=dt.date(2027,1,1); r=5
edge={dt.date(2027,1,13):"none", dt.date(2027,1,20):"one"}  # day nobody can, day only one can
three={dt.date(2027,1,1):3, dt.date(2027,1,6):3}
while d.month==1:
    ws.cell(r,1,d.strftime("%d-%m-%Y")); ws.cell(r,2,wd[d.weekday()])
    avail=[random.random()<prob[n] for n in names]
    if edge.get(d)=="none": avail=[False]*8
    if edge.get(d)=="one": avail=[False]*8; avail[names.index("Liam")]=True
    for j,a in enumerate(avail):
        c=ws.cell(r,3+j,"Ja" if a else "Nej"); c.fill=green if a else red; dv.add(c)
    ws.cell(r,11,f'=COUNTIF(C{r}:J{r},"Ja")'); ws.cell(r,12,f'=COUNTIF(C{r}:J{r},"Nej")')
    ws.cell(r,13,three.get(d,2)); 
    d+=dt.timedelta(days=1); r+=1
for col,w in zip("ABCDEFGHIJKLM",[13,10]+[11]*8+[10,10,14]): ws.column_dimensions[col].width=w
e=wb.create_sheet("Emails")
e.append(["Navn","Email"])
for n in names: e.append([n,f"{n.lower()}.test@gmail.com"])
for c in e[1]: c.font=Font(bold=True)
e.column_dimensions["A"].width=14; e.column_dimensions["B"].width=30
wb.save("Eksempel_tilgaengelighed_januar_2027.xlsx")
print("ok",r-5,"days")
