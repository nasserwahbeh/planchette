import { useEffect, useRef } from 'react';

interface CameraMirrorProps {
    readonly stream: MediaStream;
}

/** A small live mirror, so the carer can centre the person's face. */
export function CameraMirror({ stream }: CameraMirrorProps) {
    const videoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        if (videoRef.current) {
            videoRef.current.srcObject = stream;
        }
    }, [stream]);

    return (
        <video ref={videoRef} className="mirror" autoPlay muted playsInline aria-hidden="true" />
    );
}
