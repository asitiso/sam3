from pathlib import Path
from os import getenv
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    for width,height in [(640,360),(800,360),(960,432)]:
        p=b.new_page(viewport=dict(width=width,height=height),has_touch=True,is_mobile=True)
        p.set_default_timeout(5000)
        errs=[]
        p.on('pageerror',lambda e: errs.append(str(e)))
        p.goto(Path('index.html').resolve().as_uri())
        ev=p.evaluate
        def tap(s):
            x=p.locator(s).first
            x.scroll_into_view_if_needed()
            p.wait_for_timeout(260)
            x.tap()
            p.wait_for_timeout(120)
        ev("""()=>{
          localStorage.setItem('sam3pwa_bhint','1');
          for(const sc of SCENARIOS){Game.newGame(sc.id,sc.rulers);SaveFormat.read(SaveFormat.write(Game.G,{}));}
          const sc=SCENARIOS.at(-1);Game.newGame(sc.id,sc.rulers);
          window.c=Game.G.cities.find(c=>c.f>=0&&Game.serving(c.id).filter(o=>!o.done&&o.sol>0).length>=4&&CITIES[c.id].adj.some(j=>Game.C(j).f>=0&&Game.C(j).f!==c.f&&!Game.isAlly(c.f,Game.C(j).f)&&!CITIES[c.id].w.includes(j)));
          window.t=Game.C(CITIES[c.id].adj.find(j=>Game.C(j).f>=0&&Game.C(j).f!==c.f&&!Game.isAlly(c.f,Game.C(j).f)&&!CITIES[c.id].w.includes(j)));
          Game.G.cur=c.id;Game.G.month=1;Main.showMain();Main.refresh(c.id);
          c.horse=0;c.xbow=0;c.sxbow=0;Game.serving(c.id).forEach(o=>{o.item=-1;delete o.tribe;});delete Game.F(c.f).tribe;c.gold=5000;c.rice=100000;War.eng(c).ram=6;War.eng(c).cata=3;
          window.off=Game.serving(c.id).filter(o=>!o.done&&o.sol>0).slice(0,4);
          window.snapshot=JSON.stringify(Game.G);
          Cmd.war(c.id,t.id);
        }""")
        for i in range(3):
            tap(f'.offcard:visible:nth-child({i+1}), .tbl tbody tr:visible:nth-child({i+1})')
        tap('.mbtns .gold')
        p.locator('.marchdialog').wait_for()
        assert ev('''()=>[...document.querySelectorAll('.marchdialog,.marchcolumns,.marchcolumn')].every(x=>x.scrollWidth<=x.clientWidth+2&&x.getBoundingClientRect().bottom<=innerHeight+1)''')
        tap('.marchweaponhead .gold')
        assert ev('document.querySelectorAll(".weaponassignment span").length===2')
        tap('.marchofficers .btn:nth-child(2)')
        assert ev('document.querySelectorAll(".weaponassignment span").length===2')
        tap('.marchdialog .mbtns .red')
        assert ev('JSON.stringify(Game.G)===snapshot')
        ev("""()=>{
          const typeMap=Battle.weaponAssignments(off,c.id,false,'att',{ram:6});
          if(typeMap.has(off[0])||typeMap.size!==Battle.weaponCandidates(off,c.id).length)throw Error('weapon assignment');
          const ships=Battle.weaponAssignments(off,c.id,true,'att',{mong:1,nusun:1});
          if(ships.size!==2||ships.has(off[0]))throw Error('ship assignment');
          const horse=c.horse;c.horse=99;
          const cap=Battle.weaponCandidates(off,c.id).length;
          const wpCap=Battle.weaponAssignments(off,c.id,false,'att',{ram:99}).size;
          if(cap!==wpCap)throw Error('non infantry capacity');
          c.horse=horse;
          window.wp={ram:1};
          window.def=Game.serving(t.id).filter(o=>o.sol>0).slice(0,3);
          Battle.run({xp:{},city:t.id,from:c.id,naval:false,att:{f:c.f,offs:off,rice:100000,human:true,form:'어린',wp,lost:{}},def:{f:t.f,offs:def,rice:100000,human:true,form:'방진',wp:{},lost:{}}});
        }""")
        p.wait_for_timeout(550)
        assert ev('Battle.state.units.filter(u=>u.side===0&&u.type==="ram").length===1')
        tap('.unitstrip .btn:first-child')
        assert ev('Battle.state.sel && Battle.state.reach.size>1')
        xy=ev('''()=>{const B=Battle.state;return [...B.reach.keys()].map(k=>k.split(',').map(Number)).filter(([x,y])=>!(x===B.sel.x&&y===B.sel.y)).map(([x,y])=>Battle.hexCenter(x,y)).find(([x,y])=>{const r=document.querySelector('.bmap canvas').getBoundingClientRect();return x>r.left+10&&x<r.right-10&&y>r.top+10&&y<r.bottom-10&&document.elementFromPoint(x,y)?.tagName==='CANVAS'})}''')
        assert xy
        p.touchscreen.tap(*xy)
        p.wait_for_timeout(300)
        assert ev('!!Battle.state.plan')
        tap('.moveplanbuttons .gold')
        assert ev('Battle.state.sel.moved')
        tap('.bacts .btn:has-text("이동 취소")')
        assert ev('!Battle.state.sel.moved')
        assert ev('''()=>{const r=document.querySelector('.battlefooter').getBoundingClientRect();return r.bottom<=innerHeight+1&&[...document.querySelectorAll('.battlefooter .btn')].every(x=>x.getBoundingClientRect().height>=44)}''')
        # Move one enemy adjacent within the test fixture to exercise attack graphics and targeting.
        ev("""()=>{const B=Battle.state,u=B.sel,e=B.units.find(z=>z.side!==u.side);for(const k of B.reach.keys()){const [x,y]=k.split(',').map(Number);if(Battle._dist(u.x,u.y,x,y)===1){e.x=x;e.y=y;e.hid=false;window.enemy=e;break;}}Battle._select(u);}""")
        tap('.bacts button:has-text("공격")')
        assert ev('Battle.state.mode==="target"')
        tap('.bacts .btn:has-text("취소")')
        assert ev('Battle.state.reach && Battle.state.mode==="act"')
        tap('.bacts button:has-text("공격")')
        ev('Battle.tapAt(...Battle.hexCenter(enemy.x,enemy.y))')
        p.wait_for_timeout(900)
        assert ev('Battle.state.units[0].acted || Battle.state.units[0].moved || !Battle.state.units[0].alive')
        assert not errs,errs
        print(width,'march and battle passed',flush=True)
        p.close()
    b.close()
