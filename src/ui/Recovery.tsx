import { Component } from 'react';
import type { ReactNode } from 'react';

interface RecoveryProps {
    readonly children: ReactNode;
    /** Shown in place of whatever failed. */
    readonly fallback: ReactNode;
}

interface RecoveryState {
    readonly hasFailed: boolean;
}

/** Keeps one broken part from taking the board, and the bell, down with it. */
export class Recovery extends Component<RecoveryProps, RecoveryState> {
    static getDerivedStateFromError(): RecoveryState {
        return { hasFailed: true };
    }

    override state: RecoveryState = { hasFailed: false };

    override render(): ReactNode {
        return this.state.hasFailed ? this.props.fallback : this.props.children;
    }
}

/** The last resort. One large button, because someone may be waiting to speak. */
export function BoardStopped() {
    return (
        <main className="setup">
            <h1>The board stopped</h1>
            <p role="alert">Your settings and words are safe. Start it again to carry on.</p>
            <button
                type="button"
                className="button primary"
                onClick={() => {
                    window.location.reload();
                }}
            >
                Start the board again
            </button>
        </main>
    );
}
