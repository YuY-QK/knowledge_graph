import { bookOrder, ownTemplate, type Family, type Graph, type Subject } from '@kg/core';
import { Album } from '../constellation/Album.tsx';
import { ImportSheet } from '../content/ImportSheet.tsx';
import { ManyNodes } from '../content/ManyNodes.tsx';
import { NodeEditor } from '../content/NodeEditor.tsx';
import { Questions } from '../content/Questions.tsx';
import { TemplateEditor } from '../content/TemplateEditor.tsx';
import { TemplateUse } from '../content/TemplateUse.tsx';
import { ChineseDrill } from '../kid/ChineseDrill.tsx';
import { Drill } from '../kid/Drill.tsx';
import { startQuiz } from '../quiz/start.ts';
import { Explain } from '../explain/Explain.tsx';
import { KidProfile } from '../family/KidProfile.tsx';
import { Learned } from '../family/Learned.tsx';
import { PinSheet } from '../family/PinSheet.tsx';
import { LabSheet } from '../lab/LabSheet.tsx';
import { AssignToday } from '../parent/AssignToday.tsx';
import { RestoreSheet } from '../parent/Backup.tsx';
import { ConnectSheet, NoteSheet } from '../parent/Connect.tsx';
import { EraseSheet } from '../parent/Erase.tsx';
import { AssignPrep } from '../prep/AssignPrep.tsx';
import { PrepSheet } from '../prep/PrepSheet.tsx';
import { PlacementQuiz } from '../placement/PlacementQuiz.tsx';
import { PlacementSheet } from '../placement/PlacementSheet.tsx';
import { SyncSheet } from '../parent/Sync.tsx';
import { PrintSheet } from '../print/PrintSheet.tsx';
import { Quiz } from '../quiz/Quiz.tsx';
import { addQuiz } from '../../usecases/content/edit.ts';
import { waitingFor } from '../../usecases/family/explain.ts';
import { prepsOf } from '../../usecases/family/prep.ts';
import { scoped, viewingSubject } from '../../usecases/family/store.ts';
import { findLab } from '../../usecases/content/labs.ts';
import type { AppState, Dispatch } from './state.ts';

interface Props {
  state: AppState;
  family: Family;
  graph: Graph;
  dispatch: Dispatch;
  /** 孩子身份下换成这个孩子，并记住 */
  enterKid: (kid: string) => void;
  /** 这个孩子换一个学科看 */
  switchSubject: (kid: string, subject: Subject) => void;
}

/** 所有弹层从这里出 */
export function Overlays({ state: { overlay, user, onRoute }, family, graph, dispatch, enterKid, switchSubject }: Props) {
  const close = () => dispatch({ type: 'closeOverlay' });
  /** 路线里的一步做完了：回到路线，看得到进度往前走 */
  const finish = () => dispatch({ type: onRoute ? 'goRoute' : 'closeOverlay' });
  const kidOf = (id: string | undefined) => family.kids.find((kid) => kid.id === id);

  switch (overlay.type) {
    case 'quiz': {
      const kid = kidOf(overlay.kid);
      return kid ? (
        <Quiz key="quiz" kid={kid} family={family} graph={graph} set={overlay.set} onRoute={onRoute} dispatch={dispatch} />
      ) : null;
    }
    case 'constellations': {
      const kid = kidOf(overlay.kid);
      return kid ? <Album key="constellations" kid={kid} graph={graph} onClose={close} /> : null;
    }
    case 'assignToday': {
      const kid = kidOf(overlay.kid);
      return kid ? <AssignToday key="assignToday" kid={kid} family={family} graph={graph} onClose={close} /> : null;
    }
    case 'sync':
      return <SyncSheet key="sync" kids={family.kids.length} onClose={close} />;
    case 'print': {
      const kid = kidOf(overlay.kid);
      return kid ? <PrintSheet key="print" kid={kid} family={family} graph={graph} onClose={close} /> : null;
    }
    case 'explain': {
      const kid = kidOf(overlay.kid);
      return kid ? (
        <Explain key={`explain/${overlay.node}`} kid={kid} family={family} graph={graph} node={overlay.node} onFinish={finish} dispatch={dispatch} />
      ) : null;
    }
    case 'pin':
      return (
        <PinSheet
          key="pin"
          lock={overlay.then === 'change' ? null : family.lock}
          {...(overlay.then === 'change' && { hint: '设一个新的 4 位家长密码' })}
          onClose={close}
          onDone={() => {
            if (overlay.then === 'change') return close();
            if (overlay.then === 'addKid') return dispatch({ type: 'openOverlay', overlay: { type: 'kidProfile' } });
            const kid = kidOf(user?.kid) ?? family.kids[0];
            if (kid) dispatch({ type: 'switchUser', user: { role: 'parent', kid: kid.id, tab: waitingFor(family, graph, kid.id).length > 0 ? 'todo' : 'report' } });
          }}
        />
      );
    case 'kidProfile':
      return (
        <KidProfile
          key={`profile/${overlay.kid ?? ''}`}
          kid={kidOf(overlay.kid)}
          graph={graph}
          onClose={close}
          onSaved={(id, { isNew, upgraded }) => {
            if (!isNew && !upgraded) return close();
            dispatch({ type: 'viewKid', kid: id });
            dispatch({ type: 'openOverlay', overlay: { type: 'learned', kid: id, guess: true } });
          }}
        />
      );
    case 'learned': {
      const kid = kidOf(overlay.kid);
      // 家长身份下留在家长页面；第一次使用时直接进这个孩子的首页
      const leave = () => (user?.role === 'parent' ? close() : enterKid(overlay.kid));
      const subject = overlay.subject ?? viewingSubject();
      return kid ? (
        <Learned
          key={`learned/${kid.id}/${subject}`}
          kid={kid}
          subject={subject}
          {...scoped(subject)}
          guess={overlay.guess}
          onClose={leave}
          onPlacement={() => dispatch({ type: 'openOverlay', overlay: { type: 'placement', kid: kid.id, subject } })}
          onSaved={() => {
            dispatch({ type: 'viewKid', kid: kid.id });
            leave();
          }}
        />
      ) : null;
    }
    case 'placement': {
      const kid = kidOf(overlay.kid);
      const subject = overlay.subject ?? viewingSubject();
      return kid ? (
        <PlacementSheet
          key={`placement/${kid.id}/${subject}`}
          kid={kid}
          subject={subject}
          {...scoped(subject)}
          // 第一次使用时从“学到哪了”过来，还没有人在用
          onClose={() => (user ? close() : enterKid(kid.id))}
          onOpen={(node) => {
            close();
            if (subject !== viewingSubject()) switchSubject(kid.id, subject);
            dispatch({ type: 'viewKid', kid: kid.id });
            dispatch({ type: 'openNode', node: node.id, book: bookOrder(node.book) });
          }}
        />
      ) : null;
    }
    case 'placementQuiz': {
      const kid = kidOf(overlay.kid);
      const placement = family.placements.find((one) => one.id === overlay.placement);
      return kid && placement ? (
        <PlacementQuiz key={`placementQuiz/${placement.id}`} kid={kid} graph={graph} placement={placement} first={overlay.first} onRoute={onRoute} onClose={close} />
      ) : null;
    }
    case 'assignPrep': {
      const kid = kidOf(overlay.kid);
      return kid ? <AssignPrep key="assignPrep" kid={kid} family={family} graph={graph} onClose={close} /> : null;
    }
    case 'prep': {
      const kid = kidOf(overlay.kid);
      const prep = kid && prepsOf(kid, family, graph).find((one) => one.node === overlay.node);
      return prep ? <PrepSheet key={`prep/${prep.node}`} kid={kid} family={family} graph={graph} prep={prep} onRoute={onRoute} onFinish={finish} dispatch={dispatch} /> : null;
    }
    case 'lab': {
      const lab = findLab(overlay.lab);
      return lab ? <LabSheet key={`lab/${lab.id}`} lab={lab} onClose={close} /> : null;
    }
    case 'drill': {
      const node = graph.byId.get(overlay.node);
      const kid = kidOf(overlay.kid);
      const Practice = node && (node.chars || node.recite) ? ChineseDrill : Drill;
      return node ? <Practice key={`drill/${node.id}`} node={node} onClose={close} {...(kid && { onQuiz: () => startQuiz(dispatch, kid, family, node) })} /> : null;
    }
    case 'import':
      return <ImportSheet key="import" onClose={close} />;
    case 'editNode':
      return (
        <NodeEditor
          key={`edit/${overlay.node ?? ''}`}
          graph={graph}
          id={overlay.node}
          book={overlay.book}
          onClose={close}
          onSaved={(id) => {
            close();
            // 新建的接着出题
            if (overlay.node === undefined) dispatch({ type: 'openOverlay', overlay: { type: 'questions', node: id } });
          }}
        />
      );
    case 'questions': {
      const node = graph.byId.get(overlay.node);
      return node ? (
        <Questions
          key={`questions/${node.id}`}
          node={node}
          templates={family.templates}
          onNewTemplate={() => dispatch({ type: 'openOverlay', overlay: { type: 'template', node: node.id } })}
          onClose={close}
        />
      ) : null;
    }
    case 'manyNodes':
      return <ManyNodes key="manyNodes" book={overlay.book} onClose={close} />;
    case 'template': {
      const { id, copy, node } = overlay;
      // 从知识点的题目那里来的，回到那里去
      const back = () => (node === undefined ? close() : dispatch({ type: 'openOverlay', overlay: { type: 'questions', node } }));
      return (
        <TemplateEditor
          key={`template/${id ?? ''}/${copy ?? ''}`}
          family={family}
          graph={graph}
          id={id}
          copy={copy}
          node={node}
          onClose={back}
          onSaved={(saved) => {
            if (node !== undefined || id !== undefined) return back();
            // 新做好的接着选用在哪里
            dispatch({ type: 'openOverlay', overlay: { type: 'useTemplate', template: ownTemplate(saved) } });
          }}
        />
      );
    }
    case 'useTemplate':
      return (
        <TemplateUse
          key={`use/${overlay.template}`}
          family={family}
          graph={graph}
          template={overlay.template}
          book={{ grade: kidOf(user?.kid)?.grade ?? 1, term: 1 }}
          onClose={close}
          onOpen={(node) => dispatch({ type: 'openOverlay', overlay: { type: 'questions', node } })}
        />
      );
    case 'connect': {
      const node = graph.byId.get(overlay.node);
      return node ? <ConnectSheet key="connect" node={node} family={family} graph={graph} onClose={close} /> : null;
    }
    case 'note': {
      const node = graph.byId.get(overlay.node);
      return node ? <NoteSheet key="note" node={node} onClose={close} /> : null;
    }
    case 'restore':
      return <RestoreSheet key="restore" needsPin={!family.lock && family.kids.length > 0} onPin={() => dispatch({ type: 'openOverlay', overlay: { type: 'pin', then: 'parent' } })} onClose={close} />;
    case 'erase':
      return <EraseSheet key="erase" family={family} kid={kidOf(overlay.kid)} onClose={close} />;
    case 'none':
      return null;
  }
}
