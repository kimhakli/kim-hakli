"""Run from repo root with Playwright and Chromium. No live requests."""
from pathlib import Path
from urllib.parse import urlsplit,unquote
from shutil import which
from playwright.sync_api import sync_playwright
import os

url='https://kafadengi.app/tahmin.html'
key='facade00-1234-4123-a123-012345678900'
mock="""window.supabase={createClient:()=>({
 auth:{getSession:async()=>({data:{session:null}}),signInAnonymously:async()=>({data:{user:{id:'test'}}})},
 rpc:async(name,args)=>({data:await handler(name,args)})
})}"""
def serve(route):
    u=urlsplit(route.request.url)
    if u.hostname=='cdn.jsdelivr.net':
        return route.fulfill(body=mock,content_type='application/javascript')
    path=Path(u.path.lstrip('/'))
    if u.hostname=='kafadengi.app' and path.is_file():
        return route.fulfill(path=path)
    route.abort()

def check(browser,w,h,theme):
    state={}
    errors=[]
    def rpc(name,args):
        assert name=='kafa_quiz_v1'
        token=args['token']
        op=args['op']
        if op=='close':
            assert token==key
            state.clear()
            return {'status':'closed'}
        if op in ['create','play']:
            assert args['picks']=='0'*10
            state[op]=args['nick']
        if 'create' not in state or token not in [None,key]:
            return {'status':'missing'}
        result={'id':key,'name':state['create'],'expires':'2027-01-01T00:00:00Z','board':[]}
        if 'play' in state:
            result.update(score=10,board=[dict(name='Ece',score=10),dict(name=state['play'],score=10,me=bool(token))])
        result['status']=('done' if 'play' in state else 'ready') if token else 'owner'
        return result
    p=browser.new_page(viewport=dict(width=w,height=h),color_scheme=theme,permissions=['clipboard-read','clipboard-write'])
    p.set_default_timeout(3000)
    p.route('**/*',serve)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.expose_function('handler',rpc)
    def click(s):
        p.get_by_text(s,exact=True).click()
    def fits():
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    for guest in [False,True]:
        p.goto(url+('#'+key if guest else ''))
        p.locator('input').fill('Oya' if guest else 'Deniz')
        fits()
        if os.getenv('QUIZ_SHOTS') and not guest:
            p.screenshot(path=f'/tmp/start{w}.png')
        click('Tahmine başla' if guest else 'Testimi hazırla')
        click('Atla')
        click('Geri')
        for i in range(10):
            fits()
            if i==0 and os.getenv('QUIZ_SHOTS'):
                p.screenshot(path=f'/tmp/q{w}.png')
            p.locator('.choice').first.click()
        click('Cevapları gözden geçir')
        click('Tamam')
        if not guest:
            click('Davet oluştur')
            click('Bağlantıyı kopyala')
            assert p.evaluate('navigator.clipboard.readText()')==url+'#'+key
            assert unquote(p.locator('a.primary').get_attribute('href')).endswith(url+'#'+key)
        else:
            click('Puanımı gör')
            assert p.locator('.score').inner_text()=='10/10'
            assert p.locator('.mine').inner_text().startswith('1.')
            click('Kendi testini oluştur')
            p.locator('.rank').first.wait_for()
        fits()
    p.once('dialog',lambda d:d.accept())
    click('Testi kapat')
    p.locator('input').wait_for()
    p.goto(url+'#'+key)
    p.get_by_text('Bu davet artık geçerli değil.').wait_for()
    assert not errors,errors
    p.close()
    print(w,theme,'OK')

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    for size in [(320,568,'light'),(390,844,'dark'),(1280,800,'light')]:
        check(browser,*size)
    browser.close()
