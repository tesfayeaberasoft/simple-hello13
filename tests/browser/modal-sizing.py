import asyncio,json
from playwright.async_api import async_playwright
async def measure(page,label,width):
 d=page.get_by_role('dialog').last
 await d.wait_for(); await page.wait_for_timeout(400)
 box=await d.bounding_box()
 metrics=await d.evaluate('(d)=>({sw:d.scrollWidth,cw:d.clientWidth,overflow:document.documentElement.scrollWidth>innerWidth,body:Array.from(d.querySelectorAll("[data-dialog-body]")).map(x=>({sw:x.scrollWidth,cw:x.clientWidth,sh:x.scrollHeight,ch:x.clientHeight}))})')
 assert box and box['width']<=width and not metrics['overflow'],(label,box,metrics)
 assert metrics['sw']<=metrics['cw']+1,(label,metrics)
 await page.screenshot(path=f'/tmp/browser/modal-sizing/{label}-{width}.png')
 print(label,width,box,metrics)
 return box
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True)
  for width in [390,768,1440]:
   page=await b.new_page(viewport={'width':width,'height':1000}); errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://localhost:8080/baja/login');await page.get_by_role('button',name='የሰንበት ትምህርት ቤቱ ሰብሳቢ',exact=True).click();await page.wait_for_timeout(900)
   for name in ['ተማሪ መዝግብ','ዝግጅት ፍጠር','ማስታወቂያ ለጥፍ','ተግባር መድብ']:
    await page.get_by_role('button',name=name,exact=True).click();box=await measure(page,name,width)
    if name=='ተማሪ መዝግብ':
     expected={390:390,768:672,1440:896}[width];assert abs(box['width']-expected)<1,(width,box)
    if width==1440:assert abs(box['width']-896)<1,(name,box)
    await page.get_by_role('dialog').last.get_by_role('button',name='ዝጋ',exact=True).click();await page.wait_for_timeout(300)
   await page.goto('http://localhost:8080/baja/finance');await page.wait_for_timeout(700)
   print('finance buttons',await page.get_by_role('button').all_text_contents())
   await page.locator('.row-click:visible').first.click();detail=await measure(page,'finance-detail',width)
   if width==1440:assert detail['width']<896,detail
   await page.close();print('errors',errors)
  await b.close()
asyncio.run(main())
