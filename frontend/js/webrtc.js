const ICE_CONFIG={
    iceServer:[{url:"stun:stun.l.google.com:19302"}],
};

export function createPeerConnection(signaling,onStateChange){
    const pc=new RTCPeerConnection(ICE_CONFIG);
    pc.pendingCandidate=[];
    pc.onicecandidate=(event)=>{
        if(event.candidate){
            signaling.send({type:"ice",candidate:event.candidate});
        }
    };
    pc.onconnectionstatechange=()=>onStateChange(pc.connectionState);
    return pc;
}