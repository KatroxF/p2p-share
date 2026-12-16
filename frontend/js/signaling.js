export async function createRoom(){
    const response=await fetch("/rooms",{method:"POST"});
    if(response.status==429){
        throw new Error("Too many rooms created. Wait a minute and try again.")

    }if(!response.ok){
        throw new Error("Could not create a room. Check that the server is running.");
    }
    const data=await response.json()
    return data.code
}