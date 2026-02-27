import React from "react";
import { Link, useNavigate } from "react-router-dom";

type Money404Props = {
  mode?: "notfound" | "construction";
  homeHref?: string;
  backHref?: string;
  title?: string;
  subtitle?: string;
};

export default function Money404({
  mode = "notfound",
  homeHref = "/",
  backHref,
  title,
  subtitle,
}: Money404Props) {
  const isConstruction = mode === "construction";
  const nav = useNavigate();

  const defaultTitle = isConstruction
    ? "Esta vista está en construcción"
    : "Ruta no encontrada";

  const defaultSubtitle = isConstruction
    ? "Estamos armándolo. Vuelve luego (con calma y con billete)."
    : "Esta ruta se fue a hacer plata… y no volvió.";

  const mainTitle = title ?? defaultTitle;
  const mainSubtitle = subtitle ?? defaultSubtitle;

  const onBack = () => {
    if (backHref) return nav(backHref);
    nav(-1);
  };

  return (
    <div className="m404">
      <style>{css}</style>

      {/* Fondo minimal */}
      <div className="m404__bg" aria-hidden="true">
        <div className="m404__grid" />
        <div className="m404__spot m404__spot--gold" />
        <div className="m404__spot m404__spot--mint" />
      </div>

      <main className="m404__wrap">
        <section className="m404__card" role="alert" aria-live="polite">
          <div className="m404__top">
            <span className="m404__pill">
              <span className="m404__pillDot" />
              {isConstruction ? "WORK IN PROGRESS" : "404"}
            </span>

            <div className="m404__art" aria-hidden="true">
              <CoinMark code={isConstruction ? "WIP" : "404"} />
            </div>
          </div>

          <h1 className="m404__title">{mainTitle}</h1>
          <p className="m404__subtitle">{mainSubtitle}</p>

          <div className="m404__hint">
            <span className="m404__hintLabel">Tip</span>
            <p className="m404__hintText">
              {isConstruction
                ? "Revisa rutas, permisos, feature flags o la página que falta deploy."
                : "Revisa el path, el router, params o si esta vista requiere auth."}
            </p>
          </div>

          <div className="m404__actions">
            <button className="m404__btn m404__btn--ghost" onClick={onBack}>
              Volver
            </button>
            <Link className="m404__btn m404__btn--primary" to={homeHref}>
              Ir al inicio
            </Link>
          </div>

          <div className="m404__meta">
            <span>
              Estado: <strong>{isConstruction ? "en progreso" : "no encontrado"}</strong>
            </span>
            <span>
              Código: <strong>{isConstruction ? "501-ish" : "404"}</strong>
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}

function CoinMark({ code }: { code: string }) {
  // Moneda minimal + brillo sutil
  return (
    <svg viewBox="0 0 240 240" className="coin">
      <defs>
        <linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="rgba(255, 215, 130, 1)" />
          <stop offset="0.5" stopColor="rgba(255, 198, 80, 1)" />
          <stop offset="1" stopColor="rgba(170, 120, 30, 1)" />
        </linearGradient>

        <linearGradient id="gEdge" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="rgba(255,255,255,.18)" />
          <stop offset="1" stopColor="rgba(0,0,0,.18)" />
        </linearGradient>

        <clipPath id="coinClip">
          <circle cx="120" cy="120" r="82" />
        </clipPath>
      </defs>

      {/* sombra */}
      <ellipse cx="120" cy="206" rx="78" ry="14" className="coinShadow" />

      {/* moneda */}
      <g className="coinFloat">
        <circle cx="120" cy="120" r="86" className="coinOuter" />
        <circle cx="120" cy="120" r="82" className="coinInner" />
        <circle cx="120" cy="120" r="66" className="coinCore" />

        {/* brillo que pasa */}
        <g clipPath="url(#coinClip)">
          <rect x="-90" y="40" width="70" height="170" className="coinShine" />
        </g>

        {/* símbolo + código */}
        <text x="120" y="134" textAnchor="middle" className="coinSign">
          $
        </text>
        <text x="120" y="165" textAnchor="middle" className="coinCode">
          {code}
        </text>
      </g>
    </svg>
  );
}

const css = `
.m404{
  min-height:100vh;
  display:grid;
  place-items:center;
  position:relative;
  overflow:hidden;
  font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, "Noto Sans";
  color: rgba(15, 23, 42, .92);
  background: #0b0f14;
}

.m404__bg{
  position:absolute; inset:0;
  background:
    radial-gradient(1000px 600px at 20% 10%, rgba(255, 201, 88, .10), transparent 55%),
    radial-gradient(800px 520px at 80% 20%, rgba(69, 255, 195, .08), transparent 55%),
    radial-gradient(900px 600px at 40% 90%, rgba(255,255,255,.04), transparent 55%),
    linear-gradient(180deg, #070a0f 0%, #0b0f14 60%, #070a0f 100%);
}

.m404__grid{
  position:absolute; inset:-2px;
  opacity:.18;
  background-image:
    linear-gradient(to right, rgba(255,255,255,.06) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255,255,255,.06) 1px, transparent 1px);
  background-size: 44px 44px;
  mask-image: radial-gradient(circle at 50% 35%, rgba(0,0,0,1), rgba(0,0,0,0) 65%);
}

.m404__spot{
  position:absolute;
  width:540px; height:540px;
  border-radius:999px;
  filter: blur(60px);
  opacity:.35;
  animation: slowDrift 10s ease-in-out infinite alternate;
}
.m404__spot--gold{ left:-200px; top:-200px; background: rgba(255, 204, 92, .30); }
.m404__spot--mint{ right:-240px; top:-140px; background: rgba(70, 255, 205, .18); animation-duration: 12s; }

@keyframes slowDrift{
  from{ transform: translate3d(0,0,0) scale(1); }
  to{ transform: translate3d(40px,18px,0) scale(1.03); }
}

.m404__wrap{
  position:relative;
  width:min(720px, 92vw);
  padding: 24px;
}

.m404__card{
  border-radius: 22px;
  padding: 22px 22px 18px;
  background: rgba(255,255,255,.06);
  border: 1px solid rgba(255,255,255,.12);
  box-shadow: 0 24px 80px rgba(0,0,0,.55);
  backdrop-filter: blur(10px);
  color: rgba(255,255,255,.92);
}

.m404__top{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap: 14px;
}

.m404__pill{
  display:inline-flex;
  align-items:center;
  gap:10px;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,.14);
  background: rgba(0,0,0,.20);
  font-weight: 700;
  letter-spacing: .12em;
  font-size: 11px;
  color: rgba(255,255,255,.86);
  text-transform: uppercase;
}

.m404__pillDot{
  width:10px; height:10px;
  border-radius:999px;
  background: linear-gradient(135deg, rgba(255, 210, 110, 1), rgba(70, 255, 205, 1));
  box-shadow: 0 0 18px rgba(255, 210, 110, .20);
}

.m404__art{
  width: 108px;
  height: 108px;
  display:grid;
  place-items:center;
}

.m404__title{
  margin: 14px 0 6px;
  font-size: clamp(24px, 3.2vw, 38px);
  line-height: 1.08;
  letter-spacing: -0.02em;
}

.m404__subtitle{
  margin: 0 0 16px;
  opacity: .86;
  max-width: 62ch;
  font-size: 15px;
}

.m404__hint{
  display:flex;
  gap: 10px;
  align-items:flex-start;
  border: 1px solid rgba(255,255,255,.10);
  background: rgba(0,0,0,.18);
  padding: 12px 12px;
  border-radius: 16px;
}

.m404__hintLabel{
  flex: 0 0 auto;
  font-weight: 800;
  font-size: 12px;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: rgba(255, 210, 110, .95);
  margin-top: 2px;
}

.m404__hintText{
  margin:0;
  font-size: 14px;
  opacity:.88;
}

.m404__actions{
  margin-top: 16px;
  display:flex;
  gap: 10px;
  flex-wrap: wrap;
}

.m404__btn{
  appearance:none;
  border-radius: 14px;
  padding: 10px 14px;
  border: 1px solid rgba(255,255,255,.14);
  background: rgba(0,0,0,.22);
  color: rgba(255,255,255,.92);
  font-weight: 800;
  text-decoration:none;
  cursor:pointer;
  transition: transform .12s ease, background .12s ease, border-color .12s ease;
}
.m404__btn:hover{
  transform: translateY(-1px);
  background: rgba(255,255,255,.06);
  border-color: rgba(255,255,255,.22);
}
.m404__btn:active{ transform: translateY(0px); }

.m404__btn--primary{
  border-color: rgba(255, 210, 110, .28);
  background: linear-gradient(135deg, rgba(255, 210, 110, .22), rgba(70, 255, 205, .12));
}
.m404__btn--ghost{
  background: rgba(0,0,0,.18);
}

.m404__meta{
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid rgba(255,255,255,.10);
  display:flex;
  justify-content:space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  opacity: .82;
}

/* Coin */
.coin{ width: 108px; height: 108px; display:block; }
.coinShadow{ fill: rgba(0,0,0,.38); }

.coinFloat{
  transform-origin: 120px 120px;
  animation: coinBob 2.6s ease-in-out infinite;
}
@keyframes coinBob{
  0%,100%{ transform: translateY(0px); }
  50%{ transform: translateY(-6px); }
}

.coinOuter{
  fill: rgba(0,0,0,.18);
  stroke: rgba(255,255,255,.14);
  stroke-width: 2;
}
.coinInner{
  fill: url(#gGold);
  stroke: rgba(255,255,255,.18);
  stroke-width: 2;
}
.coinCore{
  fill: rgba(0,0,0,.16);
  stroke: rgba(255,255,255,.14);
  stroke-width: 2;
}

.coinShine{
  fill: rgba(255,255,255,.18);
  transform: rotate(18deg);
  animation: shinePass 2.8s ease-in-out infinite;
}
@keyframes shinePass{
  0%{ transform: translateX(-120px) rotate(18deg); opacity: 0; }
  20%{ opacity: .55; }
  50%{ opacity: .30; }
  80%{ opacity: .55; }
  100%{ transform: translateX(360px) rotate(18deg); opacity: 0; }
}

.coinSign{
  font-weight: 900;
  font-size: 48px;
  fill: rgba(255,255,255,.88);
}
.coinCode{
  font-weight: 800;
  font-size: 14px;
  letter-spacing: .18em;
  fill: rgba(255,255,255,.72);
}

/* Responsive */
@media (max-width: 520px){
  .m404__top{ align-items:flex-start; }
  .m404__art{ width: 96px; height: 96px; }
  .coin{ width: 96px; height: 96px; }
}
`;