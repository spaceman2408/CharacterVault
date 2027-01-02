import { memo, useId, useRef } from 'react';
import { star } from './star';
import { useVegaGaze, useVegaPose, type VegaAction } from './useVegaAction';
import './vega.css';

const LINE = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const HOOD = 'M20 51C18 32 30 17.5 48 17.5C66 17.5 78 32 76 51C75 65.5 63 71 48 71C33 71 21 65.5 20 51Z';
const STAR = star(8);
const MOTE = star(4.5);
const NOTE = 'M-1 5A2.4 2 0 1 1 -1 4.9V-6Q4 -5 4 -1';

const stop = (offset: number, color: string) => <stop offset={offset} style={{ stopColor: `var(${color})` }} />;

function Arm({ side, x }: { side: 'armL' | 'armR'; x: number }) {
  return (
    <g className={`ps ${side}`}>
      <g className="an">
        <circle cx={x} cy="81.5" r="4.3" fill="var(--mitt)" />
        <path
          d={`M${x - 4.5} 66C${x - 5.5} 71 ${x - 7} 75 ${x - 6.5} 78.5Q${x} 82 ${x + 6.5} 78.5C${x + 7} 75 ${x + 5.5} 71 ${x + 4.5} 66Z`}
          fill="var(--lo)"
        />
      </g>
    </g>
  );
}

/** The mascot. Every pose is always drawn; `vega.css` shows and moves the parts that `data-action` asks for. */
export const Vega = memo(function Vega({ action }: { action: VegaAction }) {
  const svgRef = useRef<SVGSVGElement>(null);
  useVegaPose(svgRef, action);
  useVegaGaze(svgRef, action);
  const id = `vega${useId().replace(/\W/g, '')}`;
  const hood = `url(#${id}hood)`;

  return (
    <svg ref={svgRef} viewBox="0 0 96 96" aria-hidden="true" className="vega">
      <defs>
        <linearGradient id={`${id}hood`} gradientUnits="userSpaceOnUse" x1="34" y1="8" x2="60" y2="72">
          {stop(0, '--hi')}
          {stop(0.42, '--a')}
          {stop(1, '--lo')}
        </linearGradient>
        <linearGradient id={`${id}robe`} gradientUnits="userSpaceOnUse" x1="48" y1="62" x2="48" y2="89">
          {stop(0, '--r2')}
          {stop(0.55, '--r1')}
        </linearGradient>
        <radialGradient id={`${id}face`} cx=".5" cy=".62" r=".62">
          {stop(0, '--void2')}
          {stop(0.8, '--void')}
        </radialGradient>
        <clipPath id={`${id}clip`}><path d={HOOD} /></clipPath>
      </defs>
      <ellipse className="shd" cx="48" cy="89" rx="29" ry="3" fill="#000" opacity=".22" />
      <g className="ps root">
        <g className="an">
          <g className="ps robe">
            <path fill={`url(#${id}robe)`} d="M35 58C27 66 22 76 20 84.5C19.4 87.5 21 89 24 88.6C32 87 40 89.2 48 88.8C56 89.2 64 87 72 88.6C75 89 76.6 87.5 76 84.5C74 76 69 66 61 58Z" />
            <path className="front" fill="var(--deep)" d="M48 66C47 74 45 82 42.5 88.7C46 89 50 89 53.5 88.7C51 82 49 74 48 66Z" />
          </g>
          <Arm side="armL" x={34} />
          <Arm side="armR" x={62} />
          <g className="ps cape">
            <path fill="var(--lo)" d="M29 58C25.5 64 24.5 69 26 72.5C38 79 58 79 70 72.5C71.5 69 70.5 64 67 58Z" />
            <path className="front" fill="var(--pale)" d="M48 71.5L51 75L48 78.5L45 75Z" />
          </g>
          <g className="ps head">
            <g className="an">
              <g className="ps tip">
                <g className="an">
                  <path fill={hood} d="M66 25C58 9 41 1.5 25 6C18.5 8 17.5 14.5 23 16.2C29.5 17.5 32.5 22 29.5 31Z" />
                </g>
              </g>
              <path fill={hood} d={HOOD} />
              <g clipPath={`url(#${id}clip)`}>
                <g className="face">
                  <path fill="var(--deep)" d="M48 31.5C61 31.5 70 40 70 51C70 62 60.5 67.5 48 67.5C35.5 67.5 26 62 26 51C26 40 35 31.5 48 31.5Z" />
                  <path fill={`url(#${id}face)`} d="M48 35C59.5 35 67 42 67 51.5C67 61 58.5 65.2 48 65.2C37.5 65.2 29 61 29 51.5C29 42 36.5 35 48 35Z" />
                  <g className="glance">
                    <g className="look">
                      <g className="eye e-open">
                        <g>
                          <g className="blink" fill="var(--pale)">
                            <ellipse cx="39" cy="51" rx="4.3" ry="6.6" />
                            <ellipse cx="57" cy="51" rx="4.3" ry="6.6" />
                          </g>
                        </g>
                      </g>
                      <g {...LINE} stroke="var(--pale)" strokeWidth="3.4">
                        <path className="eye e-shut" d="M34 51.5Q39 56 44 51.5M52 51.5Q57 56 62 51.5" />
                        <path className="eye e-happy" d="M34 53.5Q39 45.5 44 53.5M52 53.5Q57 45.5 62 53.5" />
                        <path className="eye e-sad" d="M34 54.5Q38 53.5 43 50.5M62 54.5Q58 53.5 53 50.5" />
                        <path className="eye e-sq" d="M35 47L42.5 51.5L35 56M61 47L53.5 51.5L61 56" />
                      </g>
                      <ellipse className="eye yawn" cx="48" cy="60" rx="3.6" ry="3.8" fill="var(--pale)" />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>
          <g className="prop p-book">
            <g>
              <path fill="var(--r2)" d="M48 76C39 71 29 71 21 73.5V91C30 88.5 40 89 48 93C56 89 66 88.5 75 91V73.5C67 71 57 71 48 76Z" />
              <path fill="var(--pale)" d="M48 76.5C40 71.5 31 71.3 23.5 73.3V87.8C31 86 40 86.5 48 91C56 86.5 65 86 72.5 87.8V73.3C65 71.3 56 71.5 48 76.5Z" />
              <path className="leaf" fill="var(--mitt)" d="M48 76.5C56 71.5 63 71.3 69 73V86.5C62 85.5 55 86.5 48 91Z" />
              <circle cx="21.5" cy="82" r="4.3" fill="var(--mitt)" />
              <circle cx="74.5" cy="82" r="4.3" fill="var(--mitt)" />
            </g>
          </g>
          <g className="prop p-page">
            <g>
              <path fill="var(--pale)" d="M27 74H67C70 74 70.5 77 68.5 78L71 90H25L28.5 78C25 78 24.5 74 27 74Z" />
              <path {...LINE} stroke="var(--a)" strokeWidth="2" opacity=".45" d="M34 79.5H60" />
              <path {...LINE} className="ink" stroke="var(--r2)" strokeWidth="2.2" d="M35 85.5H55" />
              <g className="quill">
                <path fill="var(--mitt)" stroke="var(--r2)" d="M58 84C62 77 70 70 82 67.5C82 75 74 82 62 84Z" />
                <path {...LINE} stroke="var(--r2)" strokeWidth="1.5" d="M55.5 86.5C61 80.5 68 75 77 71" />
                <circle cx="64" cy="81.5" r="4.3" fill="var(--mitt)" stroke="var(--r2)" strokeWidth=".8" />
              </g>
            </g>
          </g>
          <g className="prop p-sheet">
            <g>
              <path fill="var(--pale)" stroke="var(--r2)" strokeWidth="1.5" strokeLinejoin="round" d="M33 66H58L65 73V91H33Z" />
              <path fill="var(--mitt)" stroke="var(--r2)" strokeWidth="1.5" strokeLinejoin="round" d="M58 66V73H65Z" />
              <path {...LINE} stroke="var(--a)" strokeWidth="2.2" d="M38 73H51M38 79H59M38 85H54" />
              <circle cx="32" cy="82" r="4.3" fill="var(--mitt)" />
              <circle cx="66" cy="82" r="4.3" fill="var(--mitt)" />
            </g>
          </g>
          <g className="prop p-knock">
            <g>
              <path {...LINE} className="tap" stroke="var(--hi)" strokeWidth="2.2" d="M89 53L93 48.5M92 62H98M81 50V44" />
              <circle className="fist" cx="81" cy="62" r="6" fill="var(--mitt)" stroke="var(--lo)" strokeWidth="1.5" />
            </g>
          </g>
          <g className="prop p-puff">
            <g>
              <g transform="translate(74 74)">
                <circle className="puff" r="3.5" fill="var(--mitt)" />
              </g>
            </g>
          </g>
        </g>
      </g>
      <g className="prop p-ray">
        <path {...LINE} className="ray" stroke="var(--hi)" strokeWidth="2.2" d="M12 19V14M-2 26L-6 22.5M26 24L29 20M-5 41H-9" />
      </g>
      <g className="prop p-z" fill="var(--hi)">
        <svg x="17" y="22" overflow="visible">
          <path className="zz" d={star(4)} />
          <path className="zz n2" d={star(3)} />
        </svg>
      </g>
      <g className="prop p-note" {...LINE} stroke="var(--hi)" strokeWidth="2.2">
        <svg x="12" y="18" overflow="visible">
          <path className="zz" d={NOTE} />
        </svg>
        <svg x="88" y="24" overflow="visible">
          <path className="zz n2" d={NOTE} />
        </svg>
      </g>
      <g className="prop p-mote" fill="var(--sf)" stroke="var(--ss)">
        {['m1', 'm2', 'm3'].map((mote) => <path key={mote} className={mote} d={MOTE} />)}
      </g>
      <g className="prop p-burst">
        <g {...LINE} stroke="var(--hi)" strokeWidth="2.6">
          <path d="M48 -10V-15M31 5H25M65 5H71M36 -7L32 -11M60 -7L64 -11M36 17L32 21M60 17L64 21" />
        </g>
      </g>
      <g className="ps star">
        <g className="an">
          <path className="tw" d={STAR} fill="var(--sf)" stroke="var(--ss)" strokeWidth="2" strokeLinejoin="round" paintOrder="stroke" />
        </g>
      </g>
    </svg>
  );
});
