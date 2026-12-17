import app from 'flarum/forum/app';
import Component, { type ComponentAttrs } from 'flarum/common/Component';
import Button from 'flarum/common/components/Button';
import Select from 'flarum/common/components/Select';
import Group from 'flarum/common/models/Group';
import Stream from 'flarum/common/utils/Stream';
import type { ApiPayloadSingle } from 'flarum/common/Store';
import type Mithril from 'mithril';
import type Hunt from '../../common/models/Hunt';
import toast from '../utils/toast';

export interface HuntRewardsFormAttrs extends ComponentAttrs {
  hunt: Hunt;
}

const NONE = '';

// Select lists number-like keys first and in numeric order (JS object key order), which would put
// "No group" last; a prefix keeps the options in the order they are added.
const optionKey = (groupId: string) => (groupId === NONE ? NONE : `group-${groupId}`);
const groupIdOf = (key: string) => key.replace(/^group-/, '');

export default class HuntRewardsForm extends Component<HuntRewardsFormAttrs> {
  protected saving = false;
  protected groupId!: Stream<string>;
  protected message!: Stream<string>;

  oninit(vnode: Mithril.Vnode<HuntRewardsFormAttrs, this>) {
    super.oninit(vnode);

    const group = this.attrs.hunt.rewardGroup();

    this.groupId = Stream(group ? group.id()! : NONE);
    this.message = Stream(this.attrs.hunt.rewardMessage() ?? '');
  }

  view() {
    const canAwardGroups = HuntRewardsForm.canAwardGroups();
    const options: Record<string, string> = { [NONE]: app.translator.trans('fof-scavenger-hunt.forum.dashboard.rewards.no_group', {}, true) };

    app.store
      .all<Group>('groups')
      .filter((group) => ![Group.ADMINISTRATOR_ID, Group.GUEST_ID, Group.MEMBER_ID].includes(group.id()!))
      .forEach((group) => (options[optionKey(group.id()!)] = group.namePlural()));

    return (
      <form className="HuntForm Form" onsubmit={(e: SubmitEvent) => this.save(e)}>
        <div className="Form-group">
          <label>{app.translator.trans('fof-scavenger-hunt.forum.dashboard.rewards.group')}</label>
          <Select
            options={options}
            value={optionKey(this.groupId())}
            disabled={!canAwardGroups}
            onchange={(value: string) => this.groupId(groupIdOf(value))}
          />
          <div className="helpText">
            {app.translator.trans(`fof-scavenger-hunt.forum.dashboard.rewards.${canAwardGroups ? 'group_help' : 'group_locked_help'}`)}
          </div>
        </div>

        <div className="Form-group">
          <label for="hunt-reward-message">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.rewards.message')}</label>
          <textarea id="hunt-reward-message" className="FormControl" rows={5} maxlength={10000} bidi={this.message} />
          <div className="helpText">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.rewards.message_help')}</div>
        </div>

        <div className="Form-group">
          <Button type="submit" className="Button Button--primary" loading={this.saving}>
            {app.translator.trans('fof-scavenger-hunt.forum.dashboard.save')}
          </Button>
        </div>
      </form>
    );
  }

  static canAwardGroups(): boolean {
    return !!app.forum.attribute<boolean | undefined>('scavengerHuntCanAwardGroups');
  }

  protected save(e: SubmitEvent): void {
    e.preventDefault();

    const groupId = this.groupId();

    this.saving = true;

    const hunt = this.attrs.hunt;
    const data: Record<string, any> = { type: 'scavenger-hunts', id: hunt.id(), attributes: { rewardMessage: this.message() || null } };

    // The server refuses the relationship from anyone without user.editGroups, so leave it out for them.
    // Sent by hand because Model.save() drops a null relationship, so "No group" would never clear it.
    if (HuntRewardsForm.canAwardGroups()) {
      data.relationships = { rewardGroup: { data: groupId ? { type: 'groups', id: groupId } : null } };
    }

    app
      .request<ApiPayloadSingle>({
        method: 'PATCH',
        url: `${app.forum.attribute('apiUrl')}/scavenger-hunts/${hunt.id()}`,
        body: { data },
      })
      .then((payload) => {
        app.store.pushPayload(payload);
        toast(app.translator.trans('fof-scavenger-hunt.forum.dashboard.saved'));
      })
      .catch(() => {})
      .finally(() => {
        this.saving = false;
        m.redraw();
      });
  }
}
