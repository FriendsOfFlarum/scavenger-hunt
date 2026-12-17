import UserPage from 'flarum/forum/components/UserPage';
import type User from 'flarum/common/models/User';
import type Mithril from 'mithril';
import type Completion from '../../common/models/Completion';
export default class TrophiesPage extends UserPage {
    protected completions: Completion[] | null;
    protected failed: boolean;
    oninit(vnode: Mithril.Vnode): void;
    show(user: User): void;
    content(): JSX.Element;
    /**
     * On your own page, point to the hunts running now, where trophies are won.
     */
    protected emptyView(): Mithril.Children;
}
