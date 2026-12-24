import { T } from '../i18n';
import { type Tune, TUNES, useMusic } from '../music';

/** The speaker of the control room. */
export function Speaker() {
  const { on, tune, volume } = useMusic();
  return (
    <div className="speaker">
      <button className="main" aria-pressed={on} onClick={() => useMusic.setState({ on: !on })}>{T(on ? 'Музыканы өшіру' : 'Музыканы қосу')}</button>
      <fieldset className="doors"><legend>{T('Қай саз ойнасын?')}</legend>
        {(Object.keys(TUNES) as Tune[]).map((id) => (
          <label key={id}><input type="radio" name="tune" checked={tune === id} onChange={() => useMusic.setState({ tune: id, on: true })} />{T(TUNES[id].name)}</label>
        ))}
      </fieldset>
      <label className="field"><span>{T('Дауысы')}</span>
        <input type="range" min={0} max={1} step={0.02} value={volume} onChange={(e) => useMusic.setState({ volume: Number(e.target.value) })} />
      </label>
      <p className="hint">{T('Музыка осы құрылғыда ғана ойнайды.')}</p>
    </div>
  );
}
