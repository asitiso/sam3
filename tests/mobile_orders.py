from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=__import__('os').getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width,height in [(640,360),(800,360),(960,432)]:
  p=b.new_page(viewport=dict(width=width,height=height),has_touch=True,is_mobile=True)
  p.set_default_timeout(2200)
  errs=[]
  p.on("pageerror",lambda e: (errs.append(str(e)),print(str(e)[:160])))
  p.goto(Path('index.html').resolve().as_uri())
  ev=p.evaluate
  ev("""()=>{
  for(const sc of SCENARIOS) {
   Game.newGame(sc.id,sc.rulers);SaveFormat.read(SaveFormat.write(Game.G,{}));
  }
  const sc=SCENARIOS.at(-1);Game.newGame(sc.id,sc.rulers);
  window.c=Game.G.cities.find(x=>x.f>=0&&Game.serving(x.id).length>1&&Game.facCities(x.f).length>2);
  window.t=Game.facCities(c.f).find(x=>x!==c&&!CITIES[c.id].adj.includes(x.id));
  Game.G.cur=c.id; Game.G.month=1;Main.showMain();Main.refresh(c.id);
  c.gold=5000;c.rice=20000;War.eng(c).ram=6;War.eng(t).ram=10;
  window.o=Game.serving(c.id)[0];o.sol=500;o.tr=20;c.pop=80000;
  Cmd.military(c.id);
  }""")
  def tap(s):p.locator(s).first.scroll_into_view_if_needed();p.wait_for_timeout(240);p.locator(s).first.tap();p.wait_for_timeout(100)
  def check():
   assert ev('''()=>[...document.querySelectorAll(".orders,.orderbody,.orderfoot")].every(x=>x.scrollWidth<=x.clientWidth+1&&x.getBoundingClientRect().bottom<=innerHeight+1)''')
  check()
  tap('.trooprow .btn:has-text("징병")')
  assert ev('document.querySelector(".numval").value==="2000"')
  tap('.mbtns .gold')
  assert ev('o.done&&o.sol>500&&c.gold===5000-(o.sol-500)/10')
  ev('UI.closeAll();o.done=false;Cmd.military(c.id);void 0')
  tap('.trooprow .btn:has-text("훈련 →")')
  assert ev('o.done&&o.tr>30')
  ev('UI.closeAll();window.plan=Orders.cargo(c.id,t.id,null);void 0')
  check()
  assert ev('document.querySelector(".orderfoot button").disabled')
  tap('.cargorow:nth-of-type(2) .btn:has-text("절반")')
  tap('.cargorow:last-of-type .btn:has-text("최대")')
  tap('.orderfoot .btn')
  assert ev('plan.then(x=>x.mv.ram===2&&x.gold===Math.floor(c.gold/2))')
  ev('window.plan=Orders.cargo(c.id,t.id,[o]);void 0')
  tap('.orderfoot .btn')
  assert ev('plan.then(x=>!x.gold&&!x.rice)')
  ev("c.deleg='bal';t.deleg='mil';c.corps=t.corps=1;Cmd.corpsOrders(c.f);void 0")
  tap('.menulist .btn')
  tap('.menulist .btn')
  check()
  tap('.policyrow .btn:has-text("방어 한정")')
  tap('.policyrow .btn:has-text("2군단")')
  tap('.orderfoot .btn')
  assert ev("c.deleg==='bal'&&t.deleg==='mil'&&c.corps===2&&t.corps===2&&c.dgx.range==='def'")
  ev('UI.closeAll()')
  for mode in ['military','corps','economy','faction']:
   ev("MapView.mode='"+mode+"'")
   p.wait_for_timeout(110)
  ev("window.r0=t.rice;Cmd.trans(c.id,{to:t.id,rice:1000});void 0")
  tap('.offcard:visible, .tbl tbody tr:visible')
  tap('.orderfoot button')
  assert ev('t.rice===r0+950 && c.rice===19000')
  p.wait_for_timeout(1250)
  ev('UI.closeAll();Cmd.military(c.id);void 0')
  tap('.trooprow .btn:has-text("전원 훈련")')
  tap('.mbtns .gold')
  assert ev("Game.serving(c.id).every(x=>x.done || !x.sol || x.tr===100)")
  assert not errs,errs
  print(width,'passed',flush=True)
  p.close()
