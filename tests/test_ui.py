import asyncio, re
from playwright.async_api import async_playwright
B='http://localhost:8787'; import os; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'')
async def login(pg,email,name=None):
    await pg.goto(B); await pg.fill('input[name=email]',email); await pg.click('form.login .btn')
    if name:
        await pg.wait_for_selector('input[name=name]'); await pg.fill('input[name=name]',name); await pg.click('form.login .btn')
    await pg.wait_for_selector('input[name=code]')
    code=re.search(r'\d{6}',await pg.locator('form.login').inner_text()).group(0)
    await pg.fill('input[name=code]',code); await pg.click('form.login .btn')
async def main():
    async with async_playwright() as p:
        br=await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        errs=[]
        # alumna en celular
        ctx=await br.new_context(viewport={'width':390,'height':844}); pg=await ctx.new_page()
        pg.on('pageerror',lambda e:errs.append('A:'+str(e)))
        await pg.goto(B); await pg.screenshot(path=OUT+'u1_login.png')
        await login(pg,'uiana@test.cl','Ana Interfaz')
        await pg.wait_for_selector('.phone'); await pg.wait_for_timeout(300); await pg.screenshot(path=OUT+'u2_horario.png')
        await pg.click('[data-a=tab][data-v=planes]'); await pg.wait_for_timeout(200)
        await pg.click('[data-a=startpay]'); await pg.wait_for_selector('#receipt')
        open('/tmp/r.png','wb').write(open(OUT+'u2_horario.png','rb').read())
        await pg.set_input_files('#receipt','/tmp/r.png'); await pg.screenshot(path=OUT+'u3_transfer.png')
        await pg.click('[data-a=sendtransfer]'); await pg.wait_for_selector('text=Comprobante enviado'); await pg.screenshot(path=OUT+'u4_pending.png')
        # Catherine en escritorio
        c2=await br.new_context(viewport={'width':1366,'height':860}); pa=await c2.new_page()
        pa.on('pageerror',lambda e:errs.append('P:'+str(e)))
        await login(pa,'owner@example.com')
        await pa.wait_for_selector('.panel'); await pa.wait_for_timeout(300); await pa.screenshot(path=OUT+'p1_hoy.png')
        await pa.click('[data-a=ptab][data-v=pagos]'); await pa.wait_for_timeout(200)
        await pa.locator('[data-a=m-receipt]').first.click(); await pa.wait_for_timeout(600); await pa.screenshot(path=OUT+'p2_receipt.png')
        await pa.locator('.modal [data-a=approve]').click(); await pa.wait_for_timeout(600); await pa.screenshot(path=OUT+'p3_approved.png')
        # alumna reserva
        await pg.click('[data-a=payend]'); await pg.reload(); await pg.wait_for_selector('.phone')
        await pg.locator('[data-a=trybook]').first.click(); await pg.wait_for_timeout(200)
        sheet=await pg.locator('.sheet').inner_text(); print('sheet:',sheet[:90].replace('\n',' | '))
        if await pg.locator('[data-a=confirmbook]').count():
            await pg.click('[data-a=confirmbook]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT+'u5_booked.png')
        print('sheet2:',(await pg.locator('.sheet').inner_text())[:80].replace('\n',' | ') if await pg.locator('.sheet').count() else '-')
        await pg.click('[data-a=closesheet]') if await pg.locator('[data-a=closesheet]').count() else None
        await pg.click('[data-a=tab][data-v=perfil]'); await pg.wait_for_timeout(300); await pg.screenshot(path=OUT+'u6_perfil.png',full_page=True)
        await pg.click('[data-a=logout]'); await pg.wait_for_selector('form.login'); print('logout ok')
        print('ERRORES:',errs)
        await br.close()
asyncio.run(main())
