import 'react';

declare module 'react' {
    interface CSSProperties {
        '--lens'?: string;
        '--letters'?: number;
    }
}
